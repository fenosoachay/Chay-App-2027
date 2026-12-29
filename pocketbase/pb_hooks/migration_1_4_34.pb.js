/// <reference path="../pb_data/types.d.ts" />
// 1.4.34 (décembre 2026) — au démarrage, une fois : champ `view_count` (nombre de vues) sur GalleryImage, pour
// l'œil de la galerie (route compterVue, type « photo »). Idempotent : rien si le champ existe déjà.

onBootstrap((e) => {
  e.next();
  try {
    const c = $app.findCollectionByNameOrId('GalleryImage');
    if (!c.fields.getByName('view_count')) {
      c.fields.add(new NumberField({ name: 'view_count', required: false, onlyInt: true, min: 0 }));
      $app.save(c);
      $app.logger().info('[migration 1.4.34] GalleryImage.view_count ajoute');
    }
  } catch (err) {
    $app.logger().error('[migration 1.4.34] GalleryImage.view_count', 'erreur', String(err));
  }
});
