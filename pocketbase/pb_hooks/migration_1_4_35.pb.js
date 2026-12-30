/// <reference path="../pb_data/types.d.ts" />
// 1.4.35 (décembre 2026) — au démarrage, une fois (idempotent : rien si c'est déjà fait) :
//   - listes fermées : « versets » à côté de « articles » (playlists de versets), « Verset » à côté de « Article »
//     (liens de playlist, notifications…), dans les collections qui ont ces listes ;
//   - « Spécialement pour » (lib/pourQui.js) : champ pour_qui (personnes choisies) ET règles de lecture, ensemble
//     (dans le même enregistrement : jamais le champ sans la règle), sur les contenus et leurs copies ;
//   - Comment.reactions (JSON) : réactions aux commentaires (route reagirCommentaire, commentaires.pb.js).

// (Constantes DANS le gestionnaire : PocketBase n'y voit pas les variables du haut du fichier.)
onBootstrap((e) => {
  e.next();
  const VALEURS_EN_PLUS_1_4_35 = [['articles', 'versets'], ['Article', 'Verset']];
  const COLLECTIONS_LISTES_1_4_35 = ['Playlist', 'PlaylistTrack', 'PlaylistItem', 'Content', 'UserNotification', 'AppNotification'];
  for (const nom of COLLECTIONS_LISTES_1_4_35) {
    let c;
    try { c = $app.findCollectionByNameOrId(nom); } catch (_) { continue; }
    try {
      let change = false;
      for (let i = 0; i < c.fields.length; i++) {
        const f = c.fields[i];
        if (f.type() !== 'select') continue;
        const valeurs = [];
        for (let k = 0; k < f.values.length; k++) valeurs.push(f.values[k]);
        const ajout = VALEURS_EN_PLUS_1_4_35.filter(([modele, v]) => valeurs.includes(modele) && !valeurs.includes(v)).map(([, v]) => v);
        if (!ajout.length) continue;
        f.values = valeurs.concat(ajout);
        change = true;
        $app.logger().info('[migration 1.4.35] valeurs ajoutees', 'collection', nom, 'champ', f.getName(), 'valeurs', ajout.join(','));
      }
      if (change) $app.save(c);
    } catch (err) {
      $app.logger().error('[migration 1.4.35] listes fermees', 'collection', nom, 'erreur', String(err));
    }
  }
});

onBootstrap((e) => {
  e.next();
  const pq = require(`${__hooks}/lib/pourQui.js`);
  let users;
  try { users = $app.findCollectionByNameOrId('users'); } catch (_) { return; }
  for (const nom of pq.CONTENUS.concat(pq.COPIES)) {
    let c;
    try { c = $app.findCollectionByNameOrId(nom); } catch (_) { continue; }
    try {
      const avecChamp = Boolean(c.fields.getByName(pq.CHAMP));
      const liste = pq.regleAvecPourQui(c.listRule);
      const vue = pq.regleAvecPourQui(c.viewRule);
      if (avecChamp && liste === c.listRule && vue === c.viewRule) continue;
      if (!avecChamp) c.fields.add(new RelationField({ name: pq.CHAMP, collectionId: users.id, maxSelect: 200, cascadeDelete: false, required: false }));
      c.listRule = liste;
      c.viewRule = vue;
      $app.save(c);
      $app.logger().info('[migration 1.4.35] specialement pour', 'collection', nom);
    } catch (err) {
      $app.logger().error('[migration 1.4.35] specialement pour', 'collection', nom, 'erreur', String(err));
    }
  }
});

onBootstrap((e) => {
  e.next();
  try {
    const c = $app.findCollectionByNameOrId('Comment');
    if (!c.fields.getByName('reactions')) {
      c.fields.add(new JSONField({ name: 'reactions', required: false, maxSize: 200000 }));
      $app.save(c);
      $app.logger().info('[migration 1.4.35] Comment.reactions ajoute');
    }
  } catch (err) {
    $app.logger().error('[migration 1.4.35] Comment.reactions', 'erreur', String(err));
  }
});
