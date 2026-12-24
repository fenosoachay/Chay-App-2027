import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nouvelEtatParole, ordonnerAppel, suivreParole } from "./ordreAppel.js";

const P = (id, micOuvert = true) => ({ id, micOuvert });

describe("ordonnerAppel", () => {
  it("met l'appelant en haut chez les appelés, même s'il ne parle pas", () => {
    const r = ordonnerAppel({ participants: [P("b"), P("jp", false), P("moi")], initiateurId: "jp", moiId: "moi", derniereParole: { b: 5 } });
    assert.equal(r.haut, "jp");
    assert.deepEqual(r.reste, ["b", "moi"]);
  });

  it("classe les micros ouverts par dernière parole, puis les micros coupés", () => {
    const r = ordonnerAppel({
      participants: [P("jp"), P("a"), P("b"), P("c", false), P("moi", false)],
      initiateurId: "jp", moiId: "moi", derniereParole: { a: 10, b: 20, c: 30 },
    });
    assert.deepEqual(r.reste, ["b", "a", "c", "moi"]);
  });

  it("garde l'ordre d'arrivée à égalité", () => {
    const r = ordonnerAppel({ participants: [P("jp"), P("a"), P("b"), P("moi")], initiateurId: "jp", moiId: "moi" });
    assert.deepEqual(r.reste, ["a", "b", "moi"]);
  });

  it("chez l'appelant : la dernière personne qui a parlé en haut, sinon la première arrivée", () => {
    assert.equal(ordonnerAppel({ participants: [P("moi"), P("a"), P("b")], initiateurId: "moi", moiId: "moi", derniereParole: { b: 3 } }).haut, "b");
    assert.equal(ordonnerAppel({ participants: [P("moi"), P("a"), P("b")], initiateurId: "moi", moiId: "moi" }).haut, "a");
  });

  it("appelant parti : la dernière personne qui a parlé prend sa place", () => {
    const r = ordonnerAppel({ participants: [P("a"), P("b"), P("moi")], initiateurId: "jp", moiId: "moi", derniereParole: { b: 9 } });
    assert.equal(r.haut, "b");
    assert.deepEqual(r.reste, ["a", "moi"]);
  });

  it("seul dans l'appel : personne en haut", () => {
    assert.deepEqual(ordonnerAppel({ participants: [P("moi")], initiateurId: "moi", moiId: "moi" }), { haut: null, reste: ["moi"] });
  });
});

describe("suivreParole", () => {
  it("ne compte une prise de parole qu'après 1 seconde", () => {
    const e = nouvelEtatParole();
    assert.equal(suivreParole(e, ["a"], 0), false);
    assert.equal(suivreParole(e, ["a"], 900), false);
    assert.equal(suivreParole(e, ["a"], 1000), true);
    assert.equal(e.derniereParole.a, 1000);
    assert.equal(suivreParole(e, ["a"], 3000), false);
    assert.equal(e.derniereParole.a, 1000);
  });

  it("une toux (moins d'une seconde) ne change rien, une nouvelle prise de parole oui", () => {
    const e = nouvelEtatParole();
    suivreParole(e, ["a"], 0);
    suivreParole(e, [], 500);
    assert.equal(e.derniereParole.a, undefined);
    suivreParole(e, ["a"], 2000);
    assert.equal(suivreParole(e, ["a"], 3100), true);
    assert.equal(e.derniereParole.a, 3100);
  });
});
