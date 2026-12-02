import test from "node:test";
import assert from "node:assert/strict";
import {
  ETAPES, FINALE, NB_CHAPITRES, appliquerPartie, bonusSerie, chapitreOuvert, choixARetirer, etapeOuverte, finaleOuverte,
  niveauDe, normaliserProgres, pointsQuestion, preparerQuestion, pointsDavid, BADGES,
} from "./jeuDavid.js";

const TYPES = new Set(["qcm", "vf", "trou", "verset", "qui", "ordre", "situation"]);

test("jeu David : banque de questions complète (3 × 100 + 20)", () => {
  assert.equal(ETAPES.length, 3);
  const toutes = [];
  ETAPES.forEach((e, i) => {
    assert.equal(e.numero, i + 1);
    assert.ok(e.titre && e.fragment && e.verset && e.versetRef);
    assert.equal(e.chapitres.length, NB_CHAPITRES);
    e.chapitres.forEach((ch) => { assert.ok(ch.titre); assert.equal(ch.questions.length, 10, ch.titre); toutes.push(...ch.questions); });
  });
  assert.equal(FINALE.questions.length, 20);
  toutes.push(...FINALE.questions);
  assert.equal(toutes.length, 320);
  const vues = new Set();
  for (const q of toutes) {
    assert.ok(TYPES.has(q.t), q.q);
    assert.ok([1, 2, 3].includes(q.d), q.q);
    assert.equal(q.c.length, q.t === "vf" ? 2 : 4, q.q);
    assert.ok(Number.isInteger(q.r) && q.r >= 0 && q.r < q.c.length, q.q);
    assert.equal(new Set(q.c).size, q.c.length, `choix en double : ${q.q}`);
    assert.ok(q.ref && q.e && q.q, q.q);
    assert.ok(!vues.has(q.q), `question en double : ${q.q}`);
    vues.add(q.q);
  }
});

test("jeu David : points, séries et niveaux", () => {
  assert.equal(pointsQuestion({ d: 1 }), 10);
  assert.equal(pointsQuestion({ d: 2 }), 20);
  assert.equal(pointsQuestion({ d: 3 }), 30);
  assert.equal(pointsQuestion({ d: 1, b: true }), 50);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 10, 11].map(bonusSerie), [0, 0, 20, 0, 50, 0, 100, 0]);
  assert.equal(niveauDe(0).n, 1);
  assert.equal(niveauDe(0).titre, "Berger de Bethléhem");
  assert.equal(niveauDe(399).n, 1);
  assert.equal(niveauDe(400).n, 2);
  assert.equal(niveauDe(1e6).max, null);
  assert.equal(niveauDe(1e6).titre, "Roi selon le cœur de Dieu");
});

test("jeu David : mélange des choix (bonne réponse suivie), Vrai / Faux dans l'ordre, indice", () => {
  const q = { t: "qcm", c: ["A", "B", "C", "D"], r: 0 };
  for (let k = 0; k < 20; k += 1) {
    const p = preparerQuestion(q);
    assert.equal(p.choix.length, 4);
    assert.equal(p.choix.filter((c) => c.bon).length, 1);
    assert.equal(p.choix.find((c) => c.bon).texte, "A");
    const ret = choixARetirer(p.choix);
    assert.equal(ret.length, 2);
    ret.forEach((i) => assert.equal(p.choix[i].bon, false));
  }
  const vf = preparerQuestion({ t: "vf", c: ["Vrai", "Faux"], r: 1 });
  assert.deepEqual(vf.choix.map((c) => c.texte), ["Vrai", "Faux"]);
  assert.equal(vf.choix[1].bon, true);
  assert.deepEqual(choixARetirer(vf.choix), []);
});

test("jeu David : chapitres ouverts un à un, fragments, arbre, défi final, badges", () => {
  let p = normaliserProgres(null);
  assert.equal(p.pieces, 20);
  assert.ok(chapitreOuvert(p, 1, 1));
  assert.ok(!chapitreOuvert(p, 1, 2));
  assert.ok(!etapeOuverte(p, 2));
  let r = appliquerPartie(p, { etape: 1, chapitre: 1, bonnes: 6, total: 10, points: 100 });
  assert.equal(r.reussi, false);
  assert.ok(!chapitreOuvert(r.progres, 1, 2));
  r = appliquerPartie(r.progres, { etape: 1, chapitre: 1, bonnes: 7, total: 10, points: 120, meilleureSerie: 5 });
  assert.equal(r.reussi, true);
  assert.equal(r.premiereReussite, true);
  assert.ok(r.badges.includes("premier-pas"));
  assert.ok(r.badges.includes("perseverant"));
  assert.ok(r.badges.includes("serie-5"));
  assert.equal(r.pieces, 17);
  assert.ok(chapitreOuvert(r.progres, 1, 2));
  const encore = appliquerPartie(r.progres, { etape: 1, chapitre: 1, bonnes: 10, total: 10, points: 0 });
  assert.equal(encore.premiereReussite, false);
  assert.ok(encore.badges.includes("sans-faute"));
  p = r.progres;
  for (const etape of [1, 2, 3]) {
    for (let ch = 1; ch <= 10; ch += 1) {
      r = appliquerPartie(p, { etape, chapitre: ch, bonnes: 8, total: 10, points: 150 });
      p = r.progres;
    }
    assert.equal(r.fragment, etape);
    assert.ok(etapeOuverte(p, etape + 1) || etape === 3);
  }
  assert.equal(r.arbre, true);
  assert.ok(r.badges.includes("maitre"));
  assert.ok(finaleOuverte(p));
  assert.deepEqual(p.fragments, [1, 2, 3]);
  r = appliquerPartie(p, { etape: 0, bonnes: 14, total: 20, points: 300 });
  assert.equal(r.reussi, false);
  assert.equal(r.certificat, false);
  r = appliquerPartie(r.progres, { etape: 0, bonnes: 16, total: 20, points: 300, date: "2026-12-02T10:00:00Z" });
  assert.equal(r.certificat, true);
  assert.ok(r.badges.includes("fidele-eleve"));
  assert.equal(r.progres.final.date, "2026-12-02T10:00:00Z");
  r = appliquerPartie(r.progres, { etape: 0, bonnes: 20, total: 20, points: 300 });
  assert.equal(r.certificat, false);
  assert.equal(r.progres.final.date, "2026-12-02T10:00:00Z");
  assert.ok(BADGES.every((b) => b.id && b.titre && b.texte));
});

test("jeu David : points du classement (même règle que le serveur)", () => {
  assert.equal(pointsDavid(2, 3, 8), 80);
  assert.equal(pointsDavid(1, 1, 6), 0);
  assert.equal(pointsDavid(4, 0, 18), 360);
  assert.equal(pointsDavid(4, 0, 14), 0);
});
