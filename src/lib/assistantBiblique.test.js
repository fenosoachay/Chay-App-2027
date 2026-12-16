// 1.4.11 : assistant biblique hors connexion (src/lib/assistantBiblique.js), sur les vraies Bibles.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { motsCles, trouverReference, indexerBible, chercherVersets, trouverNote, repondre, lireReferences, devinerLangue, TEXTES } from "./assistantBiblique.js";

const charger = (f) => indexerBible(JSON.parse(fs.readFileSync(new URL(`../../public/data/bibles/${f}`, import.meta.url))));
const FR = charger("lsg1910_fr_CORRIGE.json");
const EN = charger("kjv_en.json");
const ES = charger("rv1909_es.json");

test("les trois Bibles ont 66 livres et environ 31 000 versets", () => {
  for (const idx of [FR, EN, ES]) {
    assert.equal(new Set(idx.map((v) => v.livre)).size, 66);
    assert.ok(idx.length > 30000, String(idx.length));
  }
  assert.ok(ES.find((v) => v.livre === "JHN" && v.chapitre === 3 && v.verset === 16).texte.startsWith("Porque de tal manera"));
});

test("mots-clés sans mots vides, dans chaque langue", () => {
  assert.deepEqual(motsCles("Qui est Melchisédek ?", "fr"), ["melchisedek"]);
  assert.deepEqual(motsCles("What does the Bible say about forgiveness?", "en"), ["forgiveness"]);
  assert.deepEqual(motsCles("¿Qué dice la Biblia sobre el perdón?", "es"), ["perdon"]);
});

test("références en français, anglais, espagnol", () => {
  assert.deepEqual(trouverReference("Jean 3:16"), { livre: "JHN", chapitre: 3, debut: 16, fin: 16 });
  assert.deepEqual(trouverReference("que dit 1 Jean 4.8 ?"), { livre: "1JN", chapitre: 4, debut: 8, fin: 8 });
  assert.deepEqual(trouverReference("Hébreux 7:1-3"), { livre: "HEB", chapitre: 7, debut: 1, fin: 3 });
  assert.deepEqual(trouverReference("1er Rois 2"), { livre: "1KI", chapitre: 2, debut: null, fin: null });
  assert.deepEqual(trouverReference("John 3:16"), { livre: "JHN", chapitre: 3, debut: 16, fin: 16 });
  assert.deepEqual(trouverReference("Salmos 23"), { livre: "PSA", chapitre: 23, debut: null, fin: null });
  assert.equal(trouverReference("Qui est Jean ?"), null);
  assert.equal(lireReferences("Genèse 14:18-20; Hébreux 7:1-3").length, 2);
});

test("versets trouvés : Melchisédek dans Genèse et Hébreux", () => {
  const { versets, total } = chercherVersets(FR, ["melchisedek"]);
  assert.ok(total >= 8, String(total));
  assert.ok(versets.some((v) => v.livre === "GEN" || v.livre === "HEB" || v.livre === "PSA"));
});

test("anglais et espagnol cherchent dans leur Bible", () => {
  assert.ok(chercherVersets(EN, ["melchizedek", "melchisedec"]).total > 0);
  assert.ok(chercherVersets(ES, ["perdon"]).total > 0);
});

test("réponse des responsables : même langue, question proche", () => {
  const notes = [
    { question: "Qui est Melchisédek ?", variantes: "roi de Salem", langue: "fr", reponse: "Le roi de Salem…", versets: "Genèse 14:18-20" },
    { question: "What is grace?", langue: "en", reponse: "…" },
  ];
  assert.equal(trouverNote(notes, "Melchisédek, qui est-ce ?", "fr")?.reponse, "Le roi de Salem…");
  assert.equal(trouverNote(notes, "Parle-moi du roi de Salem", "fr")?.reponse, "Le roi de Salem…");
  assert.equal(trouverNote(notes, "Qui est Melchisédek ?", "en"), null);
  assert.equal(trouverNote(notes, "Qui est David ?", "fr"), null);
  const r = repondre({ question: "Qui est Melchisédek ?", langue: "fr", index: FR, notes });
  assert.equal(r.note.reponse, "Le roi de Salem…");
  assert.equal(r.versetsNote.length, 3);
  assert.ok(r.versets.every((v) => !(v.livre === "GEN" && v.chapitre === 14 && v.verset >= 18 && v.verset <= 20)));
});

test("une référence donne le passage, sans recherche de mots", () => {
  const r = repondre({ question: "Jean 3:16", langue: "fr", index: FR });
  assert.equal(r.passage.length, 1);
  assert.match(r.passage[0].texte, /Car Dieu a tant aimé le monde/);
  assert.equal(r.versets.length, 0);
});

test("suggestions avec les mots tels qu'écrits ; langue devinée", () => {
  const r = repondre({ question: "Que dit la Bible sur les chameaux et les brebis ?", langue: "fr", index: FR });
  assert.ok(r.suggestions.includes("Que veut dire « chameaux » ?"), r.suggestions.join(" | "));
  assert.equal(devinerLangue("What does the Bible say about love?"), "en");
  assert.equal(devinerLangue("¿Qué dice la Biblia sobre el amor?"), "es");
  assert.ok(TEXTES.es.exemples.length === 4);
});

test("autre orthographe d'un nom propre : clés sonores", async () => {
  const { cleSonore } = await import("./assistantBiblique.js");
  for (const x of ["Melchisédek", "Melchisédec", "Melchizedek", "Melquisedec", "Melchîsedec"]) assert.equal(cleSonore(x), "melkisedek", x);
  assert.ok(chercherVersets(ES, ["melquisedec"]).total > 0);
});

test("rédaction : phrases, citations et sources numérotées, dans la langue choisie", async () => {
  const { rediger } = await import("./assistantBiblique.js");
  const notes = [{ question: "Qui est Melchisédek ?", langue: "fr", reponse: "Le roi de Salem.", versets: "Genèse 14:18-20" }];
  const r = repondre({ question: "Qui est Melchisédek ?", langue: "fr", index: FR, notes });
  const w = rediger(r, { mot: "Melchisédec", contenu: "Roi de Salem. Prêtre du Dieu Très-Haut." });
  const texte = w.paragraphes.flat().map((m) => (typeof m === "string" ? m : m.citation ? `«${m.citation}»` : `[${m.source}]`)).join("");
  assert.match(texte, /Église Chay/);
  assert.match(texte, /Genèse 14:18/);
  assert.match(texte, /revient dans \d+ versets/);
  assert.match(texte, /Westphal/);
  assert.deepEqual(w.sources.map((s) => s.n), w.sources.map((_, i) => i + 1));
  assert.ok(w.sources.some((s) => s.type === "eglise") && w.sources.some((s) => s.type === "dico") && w.sources.some((s) => s.verset));
  const en = rediger(repondre({ question: "Who is Moses?", langue: "en", index: EN }));
  assert.match(en.paragraphes.flat().filter((m) => typeof m === "string").join(""), /appears in \d+ verses/);
  assert.match(en.sources[0].libelle, /Exodus 2:10 \(KJV\)/);
  const rien = rediger(repondre({ question: "xyzzy blabla", langue: "es", index: ES }));
  assert.match(rien.paragraphes[0][0], /No encontré/);
});

test("« amor » ne trouve pas « Amorrhéen » ; « Moses » ne trouve pas « most »", () => {
  assert.ok(chercherVersets(ES, ["amor"]).versets.every((v) => !/Amorrheo/i.test(v.texte)));
  assert.equal(chercherVersets(EN, ["moses"]).premiere.livre, "EXO");
});

test("comparaison : « Compare la grace et la foi » ne cherche pas « compare »", async () => {
  const { rediger, motsCles: mc } = await import("./assistantBiblique.js");
  assert.deepEqual(mc("Compare la grace et la foi", "fr"), ["grace", "foi"]);
  const r = repondre({ question: "Compare la grace et la foi", langue: "fr", index: FR });
  assert.equal(r.comparaison.termes.length, 2);
  const texte = rediger(r).paragraphes.flat().filter((m) => typeof m === "string").join("");
  assert.match(texte, /Voici ce que la Bible dit de « grâce » et « foi »/);
  assert.match(texte, /Les deux sont réunis dans \d+ versets/);
  assert.doesNotMatch(texte, /Compare/);
  assert.ok(chercherVersets(FR, ["loi"]).versets.every((v) => !/\bLoin\b/.test(v.texte)));
});

test("sujets réservés des admins", async () => {
  const { sujetReserve } = await import("./assistantBiblique.js");
  assert.equal(sujetReserve("Que dit la Bible sur la dîme ?", "dîme\ndivorce\nfin du monde"), "dîme");
  assert.equal(sujetReserve("Quand viendra la fin du monde ?", "dîme, fin du monde"), "fin du monde");
  assert.equal(sujetReserve("Qui est Melchisédek ?", "dîme\ndivorce"), null);
  assert.equal(sujetReserve("Les divorces dans la loi", "divorce"), "divorce");
});

// 1.4.12 : la concordance parmi les sources (compte exact du mot, livres où il revient le plus).
test("concordance : compte exact et source citée", async () => {
  const { compterConcordance, concordancePour, rediger } = await import("./assistantBiblique.js");
  const conc = JSON.parse(fs.readFileSync(new URL("../../public/data/concordance/concordance-fr.json", import.meta.url)));
  const g = compterConcordance(conc, "grace");
  assert.equal(g.mot, "grâce");
  assert.equal(g.total, 259);
  assert.equal(g.parLivre[0].nomLivre, "Romains");
  assert.equal(compterConcordance(conc, "motquinexistepas"), null);
  const r = repondre({ question: "Qu'est-ce que la grâce ?", langue: "fr", index: FR, notes: [] });
  r.concordance = concordancePour(conc, r.mots);
  const { paragraphes, sources } = rediger(r, null);
  const src = sources.find((s) => s.type === "concordance");
  assert.ok(src && src.libelle.includes("« grâce », 259 versets"), JSON.stringify(sources));
  const p = paragraphes.find((x) => x.some((m) => m.source === src.n));
  assert.ok(String(p[0]).includes("259 versets"));
});

// 1.4.13 : conversation (questions de suite), passages expliqués, partage, question du jour.
test("questions de suite : reconnues dans les trois langues, avec ou sans nouveau sujet", async () => {
  const { detecterSuite, SUITES_LIBELLES } = await import("./assistantBiblique.js");
  // Ancienne formulation tapée par l'utilisateur : encore comprise.
  assert.deepEqual(detecterSuite("et dans le Nouveau Testament ?", "fr"), { type: "nt", sujet: false });
  assert.deepEqual(detecterSuite("Que dit la Nouvelle Alliance sur la grâce ?", "fr"), { type: "nt", sujet: true });
  assert.deepEqual(detecterSuite("et dans la Nouvelle Alliance ?", "fr"), { type: "nt", sujet: false });
  assert.deepEqual(detecterSuite("Dans l'Ancienne Alliance", "fr"), { type: "at", sujet: false });
  assert.deepEqual(detecterSuite("Que dit l'Ancienne Alliance sur le sabbat ?", "fr"), { type: "at", sujet: true });
  assert.equal(detecterSuite("Qui est Moïse ?", "fr"), null);
  assert.equal(detecterSuite("Tell me more", "en").type, "plus");
  assert.equal(detecterSuite("Otro versículo", "es").type, "autre");
  for (const l of ["fr", "en", "es"]) {
    for (const [k, v] of Object.entries(SUITES_LIBELLES[l])) {
      if (k === "chapitre") continue;
      assert.equal(detecterSuite(v, l)?.type, k === "passage" ? "plus" : k, `${l} ${v}`);
    }
  }
});

test("suite d'un thème : Nouvelle Alliance seulement, puis d'autres versets jamais redonnés", async () => {
  const { repondreSuite, rediger, versetsCites, LIVRES_NT } = await import("./assistantBiblique.js");
  const r = repondre({ question: "Qu'est-ce que la grâce ?", langue: "fr", index: FR, notes: [] });
  r.cites = versetsCites(rediger(r));
  const nt = repondreSuite({ type: "nt", prec: r, index: FR, question: "et dans la Nouvelle Alliance ?" });
  assert.ok(nt.versets.length && nt.versets.every((v) => LIVRES_NT.has(v.livre)));
  assert.ok(String(rediger(nt).paragraphes[0][0]).startsWith("Dans la Nouvelle Alliance"));
  const plus = repondreSuite({ type: "plus", prec: r, index: FR, question: "Explique plus" });
  const deja = new Set(r.cites);
  assert.ok(plus.versets.length && plus.versets.every((v) => !deja.has(`${v.livre}.${v.chapitre}.${v.verset}`)));
});

test("passage expliqué : contexte, références croisées, puis la suite du passage", async () => {
  const { contextePassage, versetsCroises, rangDe, repondreSuite, rediger } = await import("./assistantBiblique.js");
  const { referencesDeVersets } = await import("./referencesCroisees.js");
  const r = repondre({ question: "Explique Jean 3:16", langue: "fr", index: FR, notes: [] });
  assert.equal(r.passage[0].verset, 16);
  Object.assign(r, contextePassage(FR, r.passage));
  assert.equal(r.avant.verset, 15);
  assert.equal(r.apres.verset, 17);
  const rang = rangDe(FR, "JHN");
  assert.equal(rang, 43);
  const donnees = JSON.parse(fs.readFileSync(new URL("../../public/data/references/43.json", import.meta.url)));
  r.croisees = versetsCroises(FR, referencesDeVersets(donnees, rang, 3, [16]), 2);
  assert.equal(r.croisees.length, 2);
  const { sources } = rediger(r);
  assert.ok(sources.some((s) => s.libelle.includes("référence croisée")));
  const suite = repondreSuite({ type: "plus", prec: r, index: FR, question: "La suite du passage" });
  assert.equal(suite.passage[0].verset, 18); // 17 a déjà été cité (« juste après »)
});

test("partage : question, réponse, sources et lien ; question du jour", async () => {
  const { texteAPartager, rediger, questionDuJour } = await import("./assistantBiblique.js");
  const r = repondre({ question: "Qui est Melchisédek ?", langue: "fr", index: FR, notes: [] });
  const t = texteAPartager(r.question, rediger(r), "fr", "https://chay.fr/application-chay/");
  assert.ok(t.startsWith("📖 Qui est Melchisédek ?"));
  assert.ok(t.includes("Sources :\n• "));
  assert.ok(t.endsWith("https://chay.fr/application-chay/"));
  assert.equal(questionDuJour("fr", new Date(), { reference: "Josué 1:9", texte: "Fortifie-toi et prends courage ?" }).question, "Que dit la Bible sur « courage » ?");
  assert.equal(questionDuJour("fr", new Date(), { reference: "Genèse 1:1", texte: "Au commencement, Dieu créa les cieux et la terre." }).question, "Explique Genèse 1:1");
  assert.ok(questionDuJour("es", new Date(2026, 0, 5)).question.length > 5);
});

test("dictionnaire d'un passage : seulement les noms propres peu courants", async () => {
  const { motsDuPassage } = await import("./assistantBiblique.js");
  const conc = JSON.parse(fs.readFileSync(new URL("../../public/data/concordance/concordance-fr.json", import.meta.url)));
  const { compterConcordance } = await import("./assistantBiblique.js");
  const f = (m) => compterConcordance(conc, m)?.total || 0;
  const v = (n) => FR.find((x) => x.livre === "JHN" && x.chapitre === 3 && x.verset === n);
  assert.deepEqual(motsDuPassage([v(16)], "fr", f), []);
  assert.ok(motsDuPassage([v(14)], "fr", f).includes("moise"));
  assert.ok(motsDuPassage([v(1)], "fr", f).includes("nicodeme"));
});

// 1.4.13 : compréhension de la question, guide thématique, lecture à voix haute des références.
test("la question est comprise : intention et sujet (pas « sommes »)", async () => {
  const { comprendre } = await import("./assistantBiblique.js");
  const c = comprendre("Pourquoi nous sommes sauvés par la foi", "fr");
  assert.equal(c.intention, "pourquoi");
  assert.equal(c.theme.id, "salut");
  assert.equal(comprendre("Comment prier ?", "fr").theme.id, "priere");
  assert.equal(comprendre("J'ai peur de l'avenir", "fr").intention, "ressenti");
  assert.equal(comprendre("Qui est Melchisédek ?", "fr").intention, "qui");
  assert.equal(comprendre("je n'ai plus envie de vivre", "fr").intention, "detresse");
});

test("réponse d'un sujet : d'abord l'explication, puis les versets, puis quoi lire et quoi faire", async () => {
  const { rediger, recommandations } = await import("./assistantBiblique.js");
  const r = repondre({ question: "Pourquoi nous sommes sauvés par la foi", langue: "fr", index: FR, notes: [] });
  assert.equal(r.theme.id, "salut");
  const { paragraphes, sources } = rediger(r);
  assert.ok(!String(paragraphes[0][0]).includes("apparaît"));
  assert.ok(paragraphes.some((p) => String(p[0]).startsWith("Pourquoi par la foi")));
  assert.ok(sources.some((s) => s.libelle.startsWith("Éphésiens 2:8-9")));
  const reco = recommandations(r, FR);
  assert.ok(reco.some((x) => x.type === "lire" && x.libelle === "Romains 5"));
  assert.ok(reco.some((x) => x.type === "appli"));
  assert.deepEqual(r.suggestions, []);
});

test("tous les versets et chapitres du guide existent dans la Bible", async () => {
  const { THEMES } = await import("./assistantThemes.js");
  const { PERSONNAGES } = await import("./assistantPersonnages.js");
  const { passageDeCode, versetA } = await import("./assistantBiblique.js");
  assert.ok(THEMES.length >= 90 && PERSONNAGES.length >= 50, `${THEMES.length} sujets, ${PERSONNAGES.length} personnages`);
  for (const th of [...THEMES, ...PERSONNAGES]) {
    for (const c of th.versets || []) assert.ok(passageDeCode(FR, c), `${th.id} ${c}`);
    for (const [l, ch] of th.lire || []) assert.ok(versetA(FR, l, ch, 1), `${th.id} ${l} ${ch}`);
  }
});

test("à voix haute : « Proverbes 12:11 » se lit chapitre et verset, pas l'heure", async () => {
  const { pourLaVoix } = await import("./assistantBiblique.js");
  assert.equal(pourLaVoix("En Proverbes 12:11 (LSG) : « Celui qui cultive »", "fr"), "En Proverbes, chapitre 12, verset 11 : Celui qui cultive ");
  assert.match(pourLaVoix("Jean 3:16-18", "fr"), /chapitre 3, versets 16 à 18/);
  assert.match(pourLaVoix("John 3:16", "en"), /chapter 3, verse 16/);
});

// 1.4.27 : avis des membres (entraînement).
test("« tu peux me donner quelle info ? » ne parle plus d'argent ; « Michael » est reconnu", async () => {
  const { comprendre } = await import("./assistantBiblique.js");
  assert.notEqual(comprendre("tu peux me donner quelle info ?", "fr").theme?.id, "argent");
  assert.equal(comprendre("Que dit la Bible sur la dîme ?", "fr").theme?.id, "argent");
  assert.equal(comprendre("Michael", "fr").theme?.id, "michel");
  assert.equal(comprendre("Qui est Michel ?", "fr").theme?.id, "michel");
});
