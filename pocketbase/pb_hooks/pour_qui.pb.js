/// <reference path="../pb_data/types.d.ts" />
// 1.4.35 : « Spécialement pour » (logique et explications : lib/pourQui.js ; champ et règles : migration_1_4_35).
onRecordCreate((e) => { require(`${__hooks}/lib/pourQui.js`).heriter($app, e.record); e.next(); }, 'PlaylistTrack', 'Content');
onRecordUpdate((e) => { require(`${__hooks}/lib/pourQui.js`).heriter($app, e.record); e.next(); }, 'PlaylistTrack', 'Content');

onRecordAfterUpdateSuccess((e) => {
  e.next();
  try {
    require(`${__hooks}/lib/pourQui.js`).propager($app, e.record);
  } catch (err) {
    $app.logger().warn('[pourQui] copies non mises a jour', 'contenu', e.record.id, 'erreur', String(err).slice(0, 200));
  }
}, 'MusicTrack', 'Sermon', 'Video', 'VideoEnfant', 'Article', 'YouTubeVideo', 'GalleryImage', 'Livre', 'Announcement');
