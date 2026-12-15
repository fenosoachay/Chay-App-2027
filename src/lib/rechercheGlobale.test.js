import test from "node:test";
import assert from "node:assert/strict";
import { chercherRubriques, correspond, filtreContient, nettoyerRecherche, routeVersetBible, SOURCES, versResultats } from "./rechercheGlobale.js";

test("texte cherché nettoyé : jamais de caractère spécial transmis au serveur", () => {
  assert.equal(nettoyerRecherche("  Jésus   Christ "), "Jésus Christ");
  assert.equal(nettoyerRecherche('a"); drop'), "a drop");
  assert.equal(nettoyerRecherche("%_*.+?()[]{}|\\^$"), "");
  assert.equal(nettoyerRecherche("a"), "");
  assert.equal(nettoyerRecherche("l'amour"), "l'amour");
  assert.equal(nettoyerRecherche("x".repeat(200)).length, 60);
});

test("filtre « contient » : un des champs contient le texte", () => {
  assert.deepEqual(filtreContient("grâce", ["title", "artist"]), { $or: [{ title: { $regex: "grâce" } }, { artist: { $regex: "grâce" } }] });
});

test("chaque source ouvre le bon écran", () => {
  const src = (e) => SOURCES.find((s) => s.entite === e);
  assert.equal(versResultats(src("MusicTrack"), [{ id: "m1", title: "Hosanna", artist: "Chorale" }])[0].route, "/media?cat=music&track=m1");
  assert.equal(versResultats(src("Playlist"), [{ id: "p1", name: "Louange", category: "youtube" }])[0].route, "/media?cat=youtube&playlist=p1");
  assert.equal(versResultats(src("YouTubeVideo"), [{ id: "y1", title: "Culte", youtube_id: "abcdefghijk" }])[0].image, "https://img.youtube.com/vi/abcdefghijk/mqdefault.jpg");
  assert.equal(versResultats(src("Paroles"), [{ id: "x", title: "Chant", body: "<p>Gloire&nbsp;à <b>Dieu</b></p>" }])[0].sousTitre, "Gloire à Dieu");
  assert.equal(versResultats(src("MemberProfile"), [{ id: "mp", display_name: "Meva", created_by_id: "u1" }])[0].route, "/profile/u1");
  assert.deepEqual(versResultats(src("MemberProfile"), [{ id: "c", display_name: "Chay", created_by_id: "u2", systeme: true }]), [], "compte système caché");
  assert.deepEqual(versResultats(src("PageTexte"), [{ id: "t", title: "Autre", cle: "secret" }]), [], "page sans écran écartée");
  assert.deepEqual(versResultats(src("MusicTrack"), [{ id: "v", title: "  " }]), [], "sans titre écarté");
});

test("rubriques de l'app trouvées sans accents ni majuscules", () => {
  assert.ok(chercherRubriques("PRIERE").some((r) => r.route === "/requests"));
  assert.ok(chercherRubriques("radio").some((r) => r.route === "/media?cat=radio"));
  assert.ok(chercherRubriques("emo").some((r) => r.route === "/games/emojis"));
  assert.deepEqual(chercherRubriques("z"), []);
});

test("verset de la Bible -> lecteur", () => {
  assert.equal(routeVersetBible("fra_lsg", "JHN", 3, 16), "/bible?view=reader&translation=fra_lsg&ref=JHN%203&verse=16");
});

test("1.4.18 : recherche sans accents (motif large côté serveur, vérifié ici)", async () => {
  const { motifSansAccents, correspond, SOURCES: S } = await import("./rechercheGlobale.js");
  assert.equal(motifSansAccents("Prière"), "pr__r_");
  assert.equal(motifSansAccents("priere"), "pr__r_");
  assert.equal(motifSansAccents("ny"), ""); // trop court
  assert.equal(motifSansAccents("grâce"), "gr___"); // « _ » n'est pas un métacaractère : accepté par l'adaptateur
  const paroles = S.find((s) => s.entite === "Paroles");
  assert.ok(correspond(paroles, { title: "Ny Fitiavanao", body: "<p>Ô <b>Prière</b> sainte</p>" }, "priere"));
  assert.ok(correspond(paroles, { title: "Prière du soir" }, "PRIÈRE"));
  assert.ok(!correspond(paroles, { title: "Praire" }, "priere"));
});

test("extraits sans codes HTML : &#39; devient une apostrophe", () => {
  const src = SOURCES.find((x) => x.entite === "Paroles");
  const fiche = { id: "p1", title: "Reçois l'adoration", body: "<p>REÇOIS L&#39;ADORATION</p><p>Reçois de moi le parfum qui t&#39;es d&ucirc;</p>" };
  const st = src.sousTitre(fiche);
  assert.doesNotMatch(st, /&|<p>/);
  assert.match(st, /dû/);
  assert.match(st, /L'ADORATION/);
  assert.equal(correspond(src, fiche, "t'es"), true);
});

test("1.4.21 : ç, ñ, œ et apostrophes trouvés sans les taper", async () => {
  const { motifsSansAccents, correspond: c2, SOURCES: S } = await import("./rechercheGlobale.js");
  const paroles = S.find((s) => s.entite === "Paroles");
  assert.deepEqual(motifsSansAccents("recois"), ["r____s"]);
  assert.ok(c2(paroles, { title: "REÇOIS L'ADORATION" }, "recois"));
  assert.ok(c2(paroles, { title: "Digne", body: "<p>Reçois nos louanges</p>" }, "RECOIS"));
  assert.ok(c2(paroles, { title: "Mon cœur" }, "coeur"));
  assert.ok(c2(paroles, { title: "Mon coeur" }, "cœur"));
  assert.equal(motifsSansAccents("coeur").length, 2);
  assert.equal(motifsSansAccents("coeur")[1], "___r"); // c-œ-u-r : 4 lettres
  assert.ok(c2(paroles, { title: "x", body: "<p>Je t&#39;adore</p>" }, "t'adore"));
  assert.ok(c2(paroles, { title: "Je t’adore" }, "t'adore"));
  assert.equal(motifsSansAccents("t'adore")[0], "t%_d_r_");
  assert.ok(c2(paroles, { title: "Señor" }, "senor"));
});
