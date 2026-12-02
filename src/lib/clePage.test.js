import test from "node:test";
import assert from "node:assert/strict";
import { clePage } from "./clePage.js";

test("accueil : les paramètres d'une notification ne changent pas la clé (pas de remontage)", () => {
  assert.equal(clePage("/", ""), "/");
  assert.equal(clePage("/", "?annonce=a1"), "/");
  assert.equal(clePage("/", "?verset=d1"), "/");
  assert.equal(clePage("/", "?contenu=c1&x=2"), "/?x=2");
});

test("autres pages : la clé reste l'adresse complète", () => {
  assert.equal(clePage("/media", "?cat=verset&verset=v1"), "/media?cat=verset&verset=v1");
  assert.equal(clePage("/messages", ""), "/messages");
});
