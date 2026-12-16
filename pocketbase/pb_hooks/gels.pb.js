// 1.4.27 — « L'écran se fige » : l'app signale un gel (téléphone sans réponse plusieurs secondes) avec l'écran, la
// durée et la version (src/lib/antiGel.js). Rien n'est gardé en base : une ligne dans les journaux de PocketBase
// (Tableau de bord › Logs, filtre « [gel] »), pour retrouver les écrans en cause. Pas besoin d'être connecté ;
// 5 signalements par heure et par adresse au plus.
routerAdd('POST', '/api/fn/signalerGel', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const notif = require(`${__hooks}/lib/notifications.js`);
  return fn.run(e, 'signalerGel', 'Erreur interne', () => {
    const body = fn.readBody(e);
    let ip = '';
    try { ip = e.realIP(); } catch (_) { ip = ''; }
    if (!notif.hit(`gel:${ip || 'inconnue'}`, 5, 3600 * 1000)) return { ok: true };
    const duree = Math.max(0, Math.min(600000, Math.round(Number(body.duree_ms) || 0)));
    const ecran = String(typeof body.ecran === 'string' ? body.ecran : '').replace(/[^A-Za-z0-9/_-]/g, '').slice(0, 120);
    const version = String(typeof body.version === 'string' ? body.version : '').replace(/[^0-9.]/g, '').slice(0, 20);
    let uid = '';
    try { uid = e.auth ? e.auth.id : ''; } catch (_) { uid = ''; }
    let agent = '';
    try { agent = String(e.request.header.get('User-Agent') || '').slice(0, 160); } catch (_) { agent = ''; }
    $app.logger().warn('[gel] écran figé', 'ecran', ecran, 'duree_ms', duree, 'version', version, 'membre', uid, 'appareil', agent);
    return { ok: true };
  });
});
