import test from "node:test";
import assert from "node:assert/strict";
import { SOURCES_CONTENUS, versDocuments, chercherContenus, extraitDe, chargerContenus, aRelire, cleContenus, libelleDe } from "./assistantContenus.js";
import { plier, motif, racine, repondre, rediger, recommandations, texteSimple } from "./assistantBiblique.js";

const src = (e) => SOURCES_CONTENUS.find((s) => s.entite === e);
const outils = { plier, motif, racine };

const article = versDocuments(src("Article"), [{ id: "a1", title: "Vivre par la foi", excerpt: "Un article sur la confiance.", body: "<p>La vie chrétienne commence par la foi.</p><p>Sans la foi, il est impossible de plaire à Dieu. Elle grandit en écoutant la Parole.</p>" }]);
const paroles = versDocuments(src("Paroles"), [{ id: "p1", title: "Grâce infinie", body: "Ta grâce me suffit<br>Ta foi me relève<br>Je marche avec toi" }]);
const sermon = versDocuments(src("Sermon"), [{ id: "s1", title: "Le pardon", description: "Pardonner comme Christ nous a pardonnés.", speaker: "Pasteur Jean" }]);
const docs = [...article, ...paroles, ...sermon];

test("contenus : lignes du serveur → documents (texte sans HTML, écran à ouvrir)", () => {
  assert.equal(article[0].t, "Vivre par la foi");
  assert.equal(article[0].r, "/media?cat=articles&article=a1");
  assert.ok(!/</.test(article[0].x));
  assert.match(article[0].x, /impossible de plaire/);
  assert.equal(paroles[0].r, "/media?cat=paroles&parole=p1");
  assert.equal(sermon[0].r, "/media?cat=sermons&track=s1");
  // Sans titre ou sans écran : écarté.
  assert.equal(versDocuments(src("Article"), [{ id: "x", title: "" }]).length, 0);
  assert.equal(versDocuments(src("PageTexte"), [{ id: "x", cle: "autre", title: "T", body: "b" }]).length, 0);
  assert.equal(versDocuments(src("PageTexte"), [{ id: "x", cle: "confession", title: "Confession de foi", body: "Nous croyons" }])[0].r, "/eglise/confession");
});

test("contenus : recherche par mot, le titre compte plus, avec la phrase qui en parle", () => {
  const r = chercherContenus(docs, ["foi"], outils);
  assert.deepEqual(r.map((x) => x.doc.id), ["a1", "p1"]);
  assert.match(r[0].extrait, /foi/);
  assert.equal(chercherContenus(docs, ["pardon"], outils)[0].doc.id, "s1");
  assert.deepEqual(chercherContenus(docs, ["baleine"], outils), []);
  assert.deepEqual(chercherContenus([], ["foi"], outils), []);
});

test("contenus : extrait = la phrase qui contient le mot, 220 signes au plus", () => {
  assert.equal(extraitDe("Une phrase. Le mot est ici. Autre.", (s) => / mot /.test(` ${s} `)), "Le mot est ici.");
  assert.ok(extraitDe("x ".repeat(300), () => true).length <= 220);
  assert.equal(extraitDe("", () => true), "");
});

test("contenus : l'assistant les cite et propose de les ouvrir", () => {
  const r = repondre({ question: "Que dit la Bible sur la foi ?", langue: "fr", index: [], contenus: docs });
  assert.equal(r.contenus[0].doc.id, "a1");
  const red = rediger(r);
  const txt = texteSimple(red, "fr", { sources: true });
  assert.match(txt, /Dans l'application, l'article « Vivre par la foi » en parle/);
  assert.match(txt, /Voir aussi les paroles du chant « Grâce infinie »/);
  const s = red.sources.find((x) => x.type === "appli");
  assert.equal(s.route, "/media?cat=articles&article=a1");
  const reco = recommandations({ ...r, index: [] });
  assert.ok(reco.some((x) => x.route === "/media?cat=articles&article=a1" && /Vivre par la foi/.test(x.libelle)));
  assert.ok(reco.some((x) => x.route === "/media?cat=paroles&parole=p1"));
  // Une référence (« Jean 3:16 ») : pas de contenus.
  assert.deepEqual(repondre({ question: "Jean 3:16", langue: "fr", index: [], contenus: docs }).contenus, []);
  // Sans contenus : la réponse ne change pas.
  assert.deepEqual(repondre({ question: "la foi", langue: "fr", index: [] }).contenus, []);
});

test("contenus : en anglais, la citation est traduite", () => {
  const r = repondre({ question: "What does the Bible say about faith? foi", langue: "en", index: [], contenus: docs });
  if (r.contenus.length) assert.match(texteSimple(rediger(r), "en"), /In the app, the article/);
  assert.equal(libelleDe({ e: "Paroles" }, "es"), "la letra del canto");
});

test("contenus : chargement (sources en erreur ignorées, verset du jour futur et petites histoires inactives écartés)", async () => {
  const entities = {
    Article: { list: async (tri, n) => { assert.equal(tri, "order"); assert.equal(n, 200); return [{ id: "a", title: "A", body: "x" }]; } },
    Paroles: { list: async () => { throw new Error("hors ligne"); } },
    Devotional: { list: async () => [{ id: "d1", title: "Passé", reading_date: "2026-12-01", content: "c" }, { id: "d2", title: "Futur", reading_date: "2026-12-25", content: "c" }] },
    PetiteHistoire: { list: async () => [{ id: "h1", titre: "Active", texte: "t", actif: true }, { id: "h2", titre: "Cachée", texte: "t", actif: false }] },
  };
  const n = await chargerContenus(entities, new Date("2026-12-04T10:00:00Z"));
  assert.deepEqual(n.docs.map((d) => d.id).sort(), ["a", "d1", "h1"]);
  assert.equal(await chargerContenus({ Article: { list: async () => { throw new Error("x"); } } }), null);
  assert.equal(aRelire(null), true);
  assert.equal(aRelire({ date: Date.now() }), false);
  assert.equal(aRelire({ date: Date.now() - 7 * 3600 * 1000 }), true);
  assert.equal(cleContenus("u1"), "chay_assistant_contenus_u1");
  assert.equal(cleContenus(null), "chay_assistant_contenus_visiteur");
});

test("contenus : stock trop gros → textes raccourcis", async () => {
  const lignes = Array.from({ length: 200 }, (_, i) => ({ id: `a${i}`, title: `T${i}`, body: "mot ".repeat(1000) }));
  const ent = Object.fromEntries(["Article", "Paroles", "Sermon", "Video", "Verset", "MusicTrack", "Playlist"].map((e) => [e, { list: async () => lignes.map((l) => ({ ...l, name: l.title, description: l.body })) }]));
  const n = await chargerContenus(ent);
  assert.ok(n.docs.reduce((s, d) => s + d.x.length + d.t.length, 0) <= 1_300_000);
});

test("contenus : sujet du guide (« salut ») → aussi les contenus qui parlent des autres mots de la question", () => {
  const r = repondre({ question: "Pourquoi nous sommes sauvés par la foi", langue: "fr", index: [], contenus: docs });
  assert.ok(r.contenus.some((x) => x.doc.id === "a1"));
});
