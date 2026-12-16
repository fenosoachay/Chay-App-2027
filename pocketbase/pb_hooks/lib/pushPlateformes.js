// 1.4.22 — Cibles push selon la plateforme (DeviceToken.platform). Règles pures testées :
// pocketbase/tests/pushPlateformes.test.mjs.
//  - "ios-voip" (PushKit) : SEULEMENT pour un appel qui sonne (iOS coupe une app qui reçoit un push VoIP sans
//    afficher d'appel) ; et alors l'iPhone ne reçoit pas EN PLUS la notification classique (double sonnerie) ;
//  - "ios" / "android" : tout le reste, y compris la fin de sonnerie (push silencieux sur iPhone).

const VOIP = 'ios-voip';

function filtrer(cibles, notification) {
  const liste = Array.isArray(cibles) ? cibles : [];
  if (notification && notification.canal === 'appel') {
    const avecVoip = {};
    for (const t of liste) if (t.platform === VOIP) avecVoip[t.user] = true;
    return liste.filter((t) => t.platform === VOIP || !(t.platform === 'ios' && avecVoip[t.user]));
  }
  return liste.filter((t) => t.platform !== VOIP);
}

/** Texte signé pour refuser un appel depuis l'écran d'Apple, app fermée (route appelRefuserIos). */
function texteRefus(appelId, uid) {
  return `refus-appel:${appelId}:${uid}`;
}

module.exports = { VOIP, filtrer, texteRefus };
