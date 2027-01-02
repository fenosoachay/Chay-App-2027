/// <reference path="../pb_data/types.d.ts" />
// 1.4.38 (janvier 2027) — Jeux en ligne : au démarrage, une fois (idempotent : rien si c'est déjà fait) :
//   - collections Defi, DefiJoueur, ClassementEnLigne (règles fermées : tout passe par les routes de defis.pb.js) ;
//   - « defi » dans la liste des types de UserNotification (invitation « X vous défie »).
// (Constantes DANS le gestionnaire : PocketBase n'y voit pas les variables du haut du fichier.)
onBootstrap((e) => {
  e.next();
  const texte = (name, max) => ({ name, type: 'text', required: false, max: max || 0 });
  const nombre = (name) => ({ name, type: 'number', required: false, onlyInt: true });
  const bool = (name) => ({ name, type: 'bool', required: false });
  const json = (name) => ({ name, type: 'json', required: false, maxSize: 2000000 });
  const date = (name) => ({ name, type: 'autodate', onCreate: true, onUpdate: name === 'updated' });
  const SCHEMAS = [
    {
      name: 'Defi',
      fields: [texte('code', 8), texte('createur', 32),
        { name: 'mode', type: 'select', required: true, maxSelect: 1, values: ['multi', 'solo', 'jour'] },
        { name: 'statut', type: 'select', required: true, maxSelect: 1, values: ['attente', 'en_cours', 'fini', 'annule'] },
        nombre('max_joueurs'), json('etapes'), json('invites'), texte('jour', 10), nombre('lance_le'), nombre('fini_le'),
        date('created'), date('updated')],
      indexes: ['CREATE INDEX `idx_defi_code` ON `Defi` (`code`)', 'CREATE INDEX `idx_defi_statut` ON `Defi` (`statut`, `mode`)', 'CREATE INDEX `idx_defi_jour` ON `Defi` (`jour`)'],
    },
    {
      name: 'DefiJoueur',
      fields: [texte('defi', 32), texte('user', 32), texte('nom', 120), texte('photo', 600), bool('pret'), bool('quitte'),
        nombre('points'), nombre('temps'), nombre('etape'), nombre('question'), nombre('q_debut'), nombre('fin_etape'),
        bool('termine'), bool('compte'), json('reponses'), nombre('vu_le'), date('created'), date('updated')],
      indexes: ['CREATE UNIQUE INDEX `idx_defijoueur_defi_user` ON `DefiJoueur` (`defi`, `user`)', 'CREATE INDEX `idx_defijoueur_user` ON `DefiJoueur` (`user`)'],
    },
    {
      name: 'ClassementEnLigne',
      fields: [texte('user', 32), texte('nom', 120), texte('photo', 600), nombre('points'), nombre('defis'), nombre('victoires'), date('created'), date('updated')],
      indexes: ['CREATE UNIQUE INDEX `idx_classementenligne_user` ON `ClassementEnLigne` (`user`)', 'CREATE INDEX `idx_classementenligne_points` ON `ClassementEnLigne` (`points`)'],
    },
  ];
  for (const sc of SCHEMAS) {
    try {
      $app.findCollectionByNameOrId(sc.name);
      continue; // déjà là
    } catch (_) { /* à créer */ }
    try {
      const c = new Collection({ type: 'base', name: sc.name, listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: sc.fields, indexes: sc.indexes });
      $app.save(c);
      $app.logger().info('[migration 1.4.38] collection creee', 'collection', sc.name);
    } catch (err) {
      $app.logger().error('[migration 1.4.38] collection', 'collection', sc.name, 'erreur', String(err));
    }
  }
  // Type « defi » pour les notifications de la cloche (si le champ est une liste fermée).
  try {
    const c = $app.findCollectionByNameOrId('UserNotification');
    const f = c.fields.getByName('type');
    if (f && f.type() === 'select') {
      const valeurs = [];
      for (let i = 0; i < f.values.length; i++) valeurs.push(f.values[i]);
      if (valeurs.indexOf('defi') === -1) {
        f.values = valeurs.concat(['defi']);
        $app.save(c);
        $app.logger().info('[migration 1.4.38] type defi ajoute', 'collection', 'UserNotification');
      }
    }
  } catch (err) {
    $app.logger().error('[migration 1.4.38] UserNotification.type', 'erreur', String(err));
  }
});
