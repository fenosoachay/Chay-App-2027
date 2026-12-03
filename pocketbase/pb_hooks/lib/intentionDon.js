// 1.4.9 : formulaire « Mon intention de don ». Valide ce que le membre a rempli et en fait le texte
// lisible par les responsables (champ `message` de DonationRequest, sans changer le schéma).
// Les mêmes listes sont reprises côté appli dans src/lib/intentionDon.js.

const CONTACTS = {
  appel: 'Appel téléphonique',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  app: "Message dans l'application",
};
const DONS = {
  argent: 'Argent',
  materiel: 'Matériel (équipement, instruments…)',
  nourriture: 'Nourriture',
  vetements: 'Vêtements',
  temps: 'Mon temps (bénévolat, service)',
};
const DEVISES = { MGA: 'MGA – Ariary malgache', EUR: 'EUR – Euro', USD: 'USD – Dollar américain' };

function texte(v, max) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/**
 * Renvoie { ok: true, nom, message } ou { ok: false, erreur }.
 * Un corps vide (ancienne version de l'appli) donne l'ancien message.
 */
function lireIntention(body) {
  const b = body && typeof body === 'object' ? body : {};
  if (!b.prenom && !b.nom && !b.don) return { ok: true, nom: '', message: 'veut faire un don, contactez-le' };

  const prenom = texte(b.prenom, 60);
  const nom = texte(b.nom, 60);
  if (!prenom || !nom) return { ok: false, erreur: 'Prénom et nom requis' };
  const contact = CONTACTS[b.contact] ? b.contact : '';
  if (!contact) return { ok: false, erreur: 'Préférence de contact invalide' };
  const coordonnee = texte(b.coordonnee, 120);
  if (contact !== 'app' && !coordonnee) return { ok: false, erreur: 'Coordonnée requise' };
  if (contact === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(coordonnee)) return { ok: false, erreur: 'E-mail invalide' };
  if ((contact === 'appel' || contact === 'whatsapp') && !/^\+?[0-9 ().-]{6,25}$/.test(coordonnee)) return { ok: false, erreur: 'Numéro invalide' };
  const don = DONS[b.don] ? b.don : '';
  if (!don) return { ok: false, erreur: 'Type de don invalide' };

  const lignes = [
    'veut faire un don, contactez-le',
    `Don : ${DONS[don]}`,
  ];
  if (don === 'argent') {
    const devise = DEVISES[b.devise] ? b.devise : '';
    if (!devise) return { ok: false, erreur: 'Devise invalide' };
    const montant = texte(String(b.montant == null ? '' : b.montant), 20).replace(/[^0-9 .,]/g, '').trim();
    lignes.push(montant ? `Montant : ${montant} ${devise}` : `Devise : ${DEVISES[devise]}`);
  }
  lignes.push(`Contact : ${CONTACTS[contact]}${contact === 'app' ? '' : ` — ${coordonnee}`}`);
  const mot = texte(b.message, 500);
  if (mot) lignes.push(`Message : ${mot}`);
  return { ok: true, nom: `${prenom} ${nom}`, message: lignes.join('\n') };
}

module.exports = { CONTACTS, DONS, DEVISES, lireIntention };
