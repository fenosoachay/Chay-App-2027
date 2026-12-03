// 1.4.13 : Admin › Assistant biblique › « Télécharger pour l'entraînement ». Un seul fichier avec tout ce qu'il faut
// pour améliorer l'assistant : questions sans réponse (les plus posées d'abord), avis des membres, fiches de l'Église
// et réglages. Après le téléchargement, les questions et avis exportés sont marqués comme traités.

const nettoyer = (s, max = 600) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

/** Contenu du fichier (objet JSON). `maintenant` : Date de l'export. */
export function construireExport({ questions = [], avis = [], fiches = [], reglages = null, maintenant = new Date() }) {
  return {
    type: "chay-assistant-entrainement",
    version: 1,
    exporte_le: maintenant.toISOString(),
    consigne: "Fichier à transmettre pour entraîner l'assistant biblique de l'Église Chay (questions des membres, avis, fiches, réglages).",
    resume: {
      questions_sans_reponse: questions.length,
      avis_negatifs: avis.filter((a) => a.avis === "bas").length,
      avis_positifs: avis.filter((a) => a.avis === "haut").length,
      fiches: fiches.length,
    },
    questions_sans_reponse: [...questions]
      .sort((a, b) => (b.nombre || 0) - (a.nombre || 0))
      .map((q) => ({ question: nettoyer(q.texte, 300), langue: q.langue || "fr", fois: q.nombre || 1, derniere: q.derniere || q.updated || null })),
    avis: avis.map((a) => ({
      avis: a.avis === "haut" ? "👍" : "👎", question: nettoyer(a.question, 300), langue: a.langue || "fr",
      commentaire: nettoyer(a.commentaire, 500), fiche_utilisee: nettoyer(a.fiche, 300), reponse_donnee: nettoyer(a.resume, 600),
      date: a.created || a.created_date || null,
    })),
    fiches: fiches.map((n) => ({
      statut: n.statut || "brouillon", question: nettoyer(n.question, 300), variantes: String(n.variantes || "").trim(), langue: n.langue || "fr",
      reponse: String(n.reponse || "").trim(), versets: nettoyer(n.versets, 300), pouces_haut: n.pouce_haut || 0, pouces_bas: n.pouce_bas || 0,
    })),
    reglages: reglages ? {
      mode_strict: !!reglages.strict, recherche_bible: !reglages.sans_bible, dictionnaire: !reglages.sans_dictionnaire,
      sujets_reserves: String(reglages.sujets || "").trim(), message_reserve: String(reglages.message_reserve || "").trim(),
    } : null,
  };
}

/** Nom du fichier : « assistant-chay-2026-12-03.json ». */
export const nomExport = (maintenant = new Date()) => `assistant-chay-${maintenant.toISOString().slice(0, 10)}.json`;
