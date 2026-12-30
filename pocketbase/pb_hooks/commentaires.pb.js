/// <reference path="../pb_data/types.d.ts" />
// 1.4.35 : commentaires (photos, vidéos, publications) :
//  - mentions « @Prénom Nom » : la personne est prévenue (lib/mentionsCommentaires.js) ;
//  - réactions : POST /api/fn/reagirCommentaire { comment_id, emoji } (mêmes 6 réactions que les messages ; une par
//    personne et par commentaire ; même emoji = retirée). Champ Comment.reactions (JSON), ajouté par migration_1_4_35.

onRecordAfterCreateSuccess((e) => {
  e.next();
  try {
    require(`${__hooks}/lib/mentionsCommentaires.js`).notifier($app, e.record);
  } catch (err) {
    $app.logger().warn('[mentions] commentaire', 'id', e.record.id, 'erreur', String(err).slice(0, 200));
  }
}, 'Comment');

routerAdd('POST', '/api/fn/reagirCommentaire', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'reagirCommentaire', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Connexion requise');
    const body = fn.readBody(e);
    const lib = require(`${__hooks}/lib/reactionsMessages.js`);
    const id = typeof body.comment_id === 'string' && /^[a-z0-9]{1,64}$/i.test(body.comment_id) ? body.comment_id : '';
    const emoji = typeof body.emoji === 'string' ? body.emoji : '';
    if (!id || !lib.valide(emoji)) throw new fn.HttpError(400, 'Réaction invalide');
    const c = fn.findById('Comment', id);
    if (!c) throw new fn.HttpError(404, 'Commentaire introuvable');
    if (!c.collection().fields.getByName('reactions')) throw new fn.HttpError(503, 'Réactions pas encore disponibles');
    const avant = fn.plain(c).reactions;
    const apres = lib.appliquer(avant && typeof avant === 'object' ? avant : {}, caller.id, emoji);
    c.set('reactions', apres);
    $app.saveNoValidate(c);
    return { ok: true, reactions: apres };
  });
});
