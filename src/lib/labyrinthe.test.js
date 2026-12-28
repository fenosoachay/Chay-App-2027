import assert from "node:assert/strict";
import test from "node:test";
import { NIVEAUX_LABYRINTHE, chemin, deplacer, directionVers, etatInitial, etoilesFin, genererLabyrinthe, nouvellePartie, peutAller } from "./labyrinthe.js";
import { pointsNiveau, progresApres, ageDe } from "./jeuxNiveaux.js";

test("labyrinthe : toutes les cases reliées, sans boucle (arbre : taille² − 1 passages)", () => {
  for (const taille of [4, 7, 12]) {
    const lab = genererLabyrinthe(taille, 42 + taille);
    let passages = 0;
    for (let r = 0; r < taille; r += 1) for (let c = 0; c < taille; c += 1) {
      if (!lab.murs[r][c].e) passages += 1;
      if (!lab.murs[r][c].s) passages += 1;
    }
    assert.equal(passages, taille * taille - 1);
    for (let r = 0; r < taille; r += 1) for (let c = 0; c < taille; c += 1) assert.ok(chemin(lab, [0, 0], [r, c]).length > 0);
  }
});

test("labyrinthe : bords fermés, murs symétriques, même graine = même labyrinthe", () => {
  const lab = genererLabyrinthe(6, 9);
  assert.equal(peutAller(lab, [0, 0], "n"), false);
  assert.equal(peutAller(lab, [0, 0], "o"), false);
  for (let r = 0; r < 5; r += 1) for (let c = 0; c < 6; c += 1) assert.equal(lab.murs[r][c].s, lab.murs[r + 1][c].n);
  assert.deepEqual(genererLabyrinthe(6, 9), lab);
  assert.notDeepEqual(genererLabyrinthe(6, 10), lab);
});

test("partie : étoiles et clé placées, jamais sur le départ ni l'arrivée", () => {
  for (let n = 1; n <= 9; n += 1) {
    const p = nouvellePartie(n, 1234 + n);
    assert.equal(p.lab.taille, NIVEAUX_LABYRINTHE[n - 1].taille);
    assert.equal(p.etoiles.length, NIVEAUX_LABYRINTHE[n - 1].etoiles);
    assert.equal(Boolean(p.cle), Boolean(NIVEAUX_LABYRINTHE[n - 1].cle));
    const t = p.lab.taille - 1;
    for (const e of [...p.etoiles, ...(p.cle ? [p.cle] : [])]) {
      assert.ok(!(e[0] === 0 && e[1] === 0) && !(e[0] === t && e[1] === t));
    }
  }
});

test("déplacement : mur refusé, suivre le chemin mène à l'arrivée", () => {
  const p = nouvellePartie(3, 77);
  let e = etatInitial(p);
  assert.equal(deplacer(p, e, "n"), null);
  for (let i = 1; i < p.route.length; i += 1) {
    const d = directionVers(e.pos, p.route[i]);
    e = deplacer(p, e, d);
    assert.ok(e);
  }
  assert.equal(e.arrive, true);
  assert.equal(etoilesFin(p, e), 3); // pas d'étoile à ramasser au niveau 3
});

test("clé : la porte reste fermée sans la clé, s'ouvre avec", () => {
  const p = nouvellePartie(8, 5);
  const allerA = (etat, but) => {
    let e = etat;
    const route = chemin(p.lab, e.pos, but);
    for (let i = 1; i < route.length; i += 1) {
      const suivant = deplacer(p, e, directionVers(e.pos, route[i]));
      if (!suivant) return { bloque: true, e };
      e = suivant;
    }
    return { bloque: false, e };
  };
  const direct = allerA(etatInitial(p), p.lab.arrivee);
  assert.equal(direct.bloque, direct.e.cle ? false : true);
  const avecCle = allerA(allerA(etatInitial(p), p.cle).e, p.lab.arrivee);
  assert.equal(avecCle.bloque, false);
  assert.equal(avecCle.e.arrive, true);
});

test("étoiles de fin et points (même calcul que le serveur)", () => {
  const p = nouvellePartie(6, 3);
  assert.equal(etoilesFin(p, { ramassees: [] }), 1);
  assert.equal(etoilesFin(p, { ramassees: ["x"] }), 2);
  assert.equal(etoilesFin(p, { ramassees: ["a", "b", "c"] }), 3);
  assert.equal(pointsNiveau(1, 3), 21);
  assert.equal(pointsNiveau(9, 1), 23);
  assert.equal(pointsNiveau(10, 3), 0);
  assert.equal(pointsNiveau(4, 0), 0);
  assert.deepEqual(progresApres(null, 1, 2), { niveau: 2, etoiles: { 1: 2 } });
  assert.deepEqual(progresApres({ niveau: 5, etoiles: { 1: 3 } }, 1, 1), { niveau: 5, etoiles: { 1: 3 } });
  assert.equal(progresApres({ niveau: 9, etoiles: {} }, 9, 3).niveau, 9);
  assert.deepEqual([1, 3, 4, 6, 7, 9].map(ageDe), [0, 0, 1, 1, 2, 2]);
});
