/// <reference path="../pb_data/types.d.ts" />
// 1.4.35 : statut « en ligne » fiable (logique : lib/presence.js).
//  - last_seen_at envoyé par un membre = heure du serveur (pas celle de son téléphone) ;
//  - profils en double d'un même membre : l'heure est recopiée sur tous, quel que soit celui que l'app met à jour
//    (les anciennes versions mettaient à jour le plus récent, l'affichage lit le plus ancien).
onRecordCreateRequest((e) => {
  if (e.record.getString('last_seen_at')) e.record.set('last_seen_at', require(`${__hooks}/lib/presence.js`).heureServeur());
  e.next();
}, 'MemberProfile');

onRecordUpdateRequest((e) => {
  const avant = e.record.original().getString('last_seen_at');
  if (e.record.getString('last_seen_at') !== avant) e.record.set('last_seen_at', require(`${__hooks}/lib/presence.js`).heureServeur());
  e.next();
}, 'MemberProfile');

onRecordAfterUpdateSuccess((e) => {
  e.next();
  const pr = require(`${__hooks}/lib/presence.js`);
  const r = e.record;
  const heure = r.getString('last_seen_at');
  const membre = r.getString('created_by_id');
  if (!heure || !membre) return;
  try {
    const autres = $app.findRecordsByFilter('MemberProfile', 'created_by_id = {:u} && id != {:id}', '', 20, 0, { u: membre, id: r.id });
    for (const p of autres) {
      if (!pr.doublonEnRetard(p.getString('last_seen_at'), heure)) continue;
      p.set('last_seen_at', heure);
      $app.save(p);
    }
  } catch (_) {
    $app.logger().warn('[presence] doublons non mis à jour', 'profil', r.id);
  }
}, 'MemberProfile');
