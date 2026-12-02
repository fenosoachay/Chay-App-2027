// La vie de David : la quête de l'Arbre de vie (1.4.8, Jeux de réflexion). Règles pures, testées (jeuDavid.test.js).
//  - 3 étapes (Le jeune berger, Le roi guerrier, L'héritage de David) de 10 chapitres × 10 questions ;
//  - un chapitre est réussi avec 7 bonnes réponses sur 10 et ouvre le suivant ; une étape finie donne un fragment ;
//  - les 3 fragments : l'Arbre de vie est restauré, titre « Maître du roi David », défi final (20 questions,
//    réussi à 15) puis certificat « Fidèle élève de la vie de David » ;
//  - points : facile 10, moyen 20, difficile 30, défi Écriture 50 ; séries : 3 de suite +20, 5 +50, 10 +100 ;
//  - XP (= points gagnés), niveaux, pièces d'or (indice : retirer 2 mauvaises réponses pour 5 pièces), badges.
// Progrès gardé sur le compte (ProgresJeu, jeu « david ») ; points du classement : serveur (lib/scores.js).
import etape1 from "../data/david/etape1.js";
import etape2 from "../data/david/etape2.js";
import etape3 from "../data/david/etape3.js";
import finale from "../data/david/final.js";

export const ETAPES = [etape1, etape2, etape3];
export const FINALE = finale;
export const NB_CHAPITRES = 10;
export const REUSSITE_CHAPITRE = 7;
export const REUSSITE_FINAL = 15;
export const PRIX_INDICE = 5;

export const POINTS = { 1: 10, 2: 20, 3: 30 };
export const POINTS_ECRITURE = 50;
export const LIBELLE_DIFFICULTE = { 1: "Facile", 2: "Moyen", 3: "Difficile" };
export const LIBELLE_TYPE = {
  qcm: "Choix multiple", vf: "Vrai ou faux", trou: "Texte à compléter", verset: "Quel verset ?",
  qui: "Qui est-ce ?", ordre: "Dans l'ordre", situation: "Que se passe-t-il ?",
};

/** Points d'une bonne réponse. */
export const pointsQuestion = (q) => (q?.b ? POINTS_ECRITURE : POINTS[q?.d] || 10);

/** Bonus gagné quand la série de bonnes réponses atteint 3, 5 ou 10. */
export function bonusSerie(serie) {
  if (serie === 3) return 20;
  if (serie === 5) return 50;
  if (serie === 10) return 100;
  return 0;
}

export const NIVEAUX = [
  { min: 0, titre: "Berger de Bethléhem" },
  { min: 400, titre: "Musicien du roi" },
  { min: 1000, titre: "Porteur d'armes" },
  { min: 1800, titre: "Vainqueur de Goliath" },
  { min: 2800, titre: "Chef de mille" },
  { min: 4000, titre: "Chef des vaillants" },
  { min: 5400, titre: "Roi de Juda" },
  { min: 7000, titre: "Roi d'Israël" },
  { min: 8800, titre: "Roi selon le cœur de Dieu" },
];

/** { n (1…), titre, min, max (null au dernier), prochain (XP restant) }. */
export function niveauDe(xp) {
  const x = Math.max(0, Number(xp) || 0);
  let i = 0;
  while (i + 1 < NIVEAUX.length && x >= NIVEAUX[i + 1].min) i += 1;
  const max = NIVEAUX[i + 1]?.min ?? null;
  return { n: i + 1, titre: NIVEAUX[i].titre, min: NIVEAUX[i].min, max, prochain: max === null ? 0 : max - x };
}

/** Mélange de Fisher-Yates (rng : 0 ≤ x < 1). */
export function melanger(liste, rng = Math.random) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Question prête à jouer : choix mélangés (sauf Vrai / Faux), `r` recalculé. */
export function preparerQuestion(q, rng = Math.random) {
  if (q.t === "vf") return { ...q, choix: q.c.map((texte, i) => ({ texte, bon: i === q.r })) };
  const choix = melanger(q.c.map((texte, i) => ({ texte, bon: i === q.r })), rng);
  return { ...q, choix };
}

/** Indice : les 2 mauvaises réponses à retirer (indices dans `choix`) ; [] pour Vrai / Faux. */
export function choixARetirer(choix, rng = Math.random) {
  if (!Array.isArray(choix) || choix.length < 4) return [];
  return melanger(choix.map((c, i) => (c.bon ? -1 : i)).filter((i) => i >= 0), rng).slice(0, 2);
}

export const cleChapitre = (etape, ch) => `${etape}-${ch}`;

export const PROGRES_VIDE = { xp: 0, pieces: 20, chapitres: {}, fragments: [], final: null, badges: [], ecriture: 0, sansFaute: 0, echecs: 0, meilleureSerie: 0 };

/** Progrès lu (valeurs manquantes complétées, valeurs absurdes corrigées). */
export function normaliserProgres(p) {
  const s = p && typeof p === "object" ? p : {};
  const nb = (v) => Math.max(0, Math.floor(Number(v) || 0));
  return {
    xp: nb(s.xp),
    pieces: s.pieces === undefined ? PROGRES_VIDE.pieces : nb(s.pieces),
    chapitres: s.chapitres && typeof s.chapitres === "object" ? s.chapitres : {},
    fragments: Array.isArray(s.fragments) ? s.fragments.filter((f) => [1, 2, 3].includes(f)) : [],
    final: s.final && typeof s.final === "object" ? s.final : null,
    badges: Array.isArray(s.badges) ? s.badges : [],
    ecriture: nb(s.ecriture),
    sansFaute: nb(s.sansFaute),
    echecs: nb(s.echecs),
    meilleureSerie: nb(s.meilleureSerie),
  };
}

export const chapitreReussi = (p, etape, ch) => Boolean(p.chapitres[cleChapitre(etape, ch)]?.reussi);
export const etapeOuverte = (p, etape) => etape === 1 || p.fragments.includes(etape - 1);
export const chapitreOuvert = (p, etape, ch) => etapeOuverte(p, etape) && (ch === 1 || chapitreReussi(p, etape, ch - 1));
export const nbChapitresReussis = (p, etape) => Array.from({ length: NB_CHAPITRES }, (_, i) => i + 1).filter((ch) => chapitreReussi(p, etape, ch)).length;
export const arbreComplet = (p) => [1, 2, 3].every((f) => p.fragments.includes(f));
export const finaleOuverte = (p) => arbreComplet(p);

export const BADGES = [
  { id: "premier-pas", titre: "Premier pas", texte: "Réussir un premier chapitre", icone: "sprout" },
  { id: "goliath", titre: "Vainqueur de Goliath", texte: "Réussir le chapitre « David et Goliath »", icone: "swords" },
  { id: "ami-fidele", titre: "Ami fidèle", texte: "Réussir le chapitre de Jonathan", icone: "heart" },
  { id: "sans-faute", titre: "Sans faute", texte: "10 bonnes réponses sur 10 dans un chapitre", icone: "star" },
  { id: "serie-5", titre: "Cœur vaillant", texte: "5 bonnes réponses de suite", icone: "flame" },
  { id: "serie-10", titre: "Inébranlable", texte: "10 bonnes réponses de suite", icone: "flame" },
  { id: "ecriture-10", titre: "Chercheur des Écritures", texte: "Réussir 10 défis Écriture", icone: "book" },
  { id: "perseverant", titre: "Persévérant", texte: "Réussir un chapitre après l'avoir manqué", icone: "shield" },
  { id: "repentance", titre: "Cœur pur", texte: "Réussir le chapitre « Nathan et la repentance »", icone: "heart" },
  { id: "racine", titre: "La Racine de la foi", texte: "Terminer l'étape 1", icone: "sprout" },
  { id: "tronc", titre: "Le Tronc de la sagesse", texte: "Terminer l'étape 2", icone: "tree" },
  { id: "couronne", titre: "La Couronne de l'héritage", texte: "Terminer l'étape 3", icone: "crown" },
  { id: "maitre", titre: "Maître du roi David", texte: "Réunir les 3 fragments de l'Arbre de vie", icone: "crown" },
  { id: "fidele-eleve", titre: "Fidèle élève de la vie de David", texte: "Réussir le défi final", icone: "award" },
  { id: "tresor", titre: "Trésor du roi", texte: "Posséder 200 pièces d'or", icone: "coins" },
];

/**
 * Bilan d'une partie (chapitre ou défi final) appliqué au progrès.
 * partie = { etape (1-3, ou 0 pour le défi final), chapitre, bonnes, total, points, ecriture, meilleureSerie }.
 * Renvoie { progres, reussi, premiereReussite, fragment (numéro ou null), arbre (vrai si complété ici),
 *           certificat (vrai si défi final réussi la 1re fois), badges (nouveaux), pieces (gagnées) }.
 */
export function appliquerPartie(progresIn, partie) {
  const p = normaliserProgres(JSON.parse(JSON.stringify(progresIn || {})));
  const finaleJouee = partie.etape === 0;
  const seuil = finaleJouee ? REUSSITE_FINAL : REUSSITE_CHAPITRE;
  const reussi = partie.bonnes >= seuil;
  let pieces = Math.max(0, partie.bonnes);
  p.xp += Math.max(0, partie.points || 0);
  p.ecriture += Math.max(0, partie.ecriture || 0);
  p.meilleureSerie = Math.max(p.meilleureSerie, partie.meilleureSerie || 0);
  if (partie.bonnes === partie.total && partie.total > 0) p.sansFaute += 1;
  let premiereReussite = false;
  let fragment = null;
  let arbre = false;
  let certificat = false;
  const avaitEchoue = (cle) => Boolean(p.chapitres[cle] && !p.chapitres[cle].reussi && p.chapitres[cle].essais > 0);
  let perseverant = false;
  if (finaleJouee) {
    const avant = p.final;
    premiereReussite = reussi && !avant?.reussi;
    p.final = { meilleur: Math.max(avant?.meilleur || 0, partie.bonnes), reussi: Boolean(avant?.reussi || reussi), date: premiereReussite ? partie.date || new Date().toISOString() : avant?.date || null };
    if (premiereReussite) { certificat = true; pieces += 100; }
  } else {
    const cle = cleChapitre(partie.etape, partie.chapitre);
    const avant = p.chapitres[cle];
    premiereReussite = reussi && !avant?.reussi;
    perseverant = premiereReussite && avaitEchoue(cle);
    p.chapitres[cle] = { meilleur: Math.max(avant?.meilleur || 0, partie.bonnes), reussi: Boolean(avant?.reussi || reussi), essais: (avant?.essais || 0) + 1 };
    if (!reussi) p.echecs += 1;
    if (premiereReussite) pieces += 10;
    if (premiereReussite && nbChapitresReussis(p, partie.etape) === NB_CHAPITRES && !p.fragments.includes(partie.etape)) {
      fragment = partie.etape;
      p.fragments = [...p.fragments, partie.etape].sort();
      pieces += 50;
      arbre = arbreComplet(p);
    }
  }
  p.pieces += pieces;
  const gagnes = [];
  const donner = (id, condition) => { if (condition && !p.badges.includes(id)) { p.badges.push(id); gagnes.push(id); } };
  donner("premier-pas", Object.values(p.chapitres).some((c) => c.reussi));
  donner("goliath", chapitreReussi(p, 1, 6));
  donner("ami-fidele", chapitreReussi(p, 1, 7));
  donner("repentance", chapitreReussi(p, 2, 7));
  donner("sans-faute", p.sansFaute > 0);
  donner("serie-5", p.meilleureSerie >= 5);
  donner("serie-10", p.meilleureSerie >= 10);
  donner("ecriture-10", p.ecriture >= 10);
  donner("perseverant", perseverant);
  donner("racine", p.fragments.includes(1));
  donner("tronc", p.fragments.includes(2));
  donner("couronne", p.fragments.includes(3));
  donner("maitre", arbreComplet(p));
  donner("fidele-eleve", Boolean(p.final?.reussi));
  donner("tresor", p.pieces >= 200);
  return { progres: p, reussi, premiereReussite, fragment, arbre, certificat, badges: gagnes, pieces };
}

/** Message d'encouragement biblique selon le résultat. */
export function encouragement(reussi, etape) {
  if (reussi) {
    return [
      "« L'Éternel est mon berger : je ne manquerai de rien. » (Psaume 23:1)",
      "« Fortifie-toi et prends courage. » (1 Chroniques 22:13)",
      "« La victoire appartient à l'Éternel. » (1 Samuel 17:47)",
    ][(etape || 0) % 3];
  }
  return "« David se fortifia en l'Éternel, son Dieu. » (1 Samuel 30:6) Relisez le passage et réessayez !";
}

/** Points du classement (même règle que pocketbase/pb_hooks/lib/scores.js) : envoyés à la 1re réussite seulement. */
export function pointsDavid(etape, chapitre, bonnes) {
  if (etape >= 1 && etape <= 3) return chapitre >= 1 && chapitre <= 10 && bonnes >= 7 && bonnes <= 10 ? 5 * etape * bonnes : 0;
  if (etape === 4) return bonnes >= 15 && bonnes <= 20 ? 20 * bonnes : 0;
  return 0;
}
