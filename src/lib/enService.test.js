import test from "node:test";
import assert from "node:assert/strict";
import { estDemandeService, profilOuvrable, etatFiche } from "./enService.js";
import { romain, routeReference, listeReferences, declarationDepuisBlocs, decouperTitre } from "./pagesEglise.js";
import { chargerLib } from "../../pocketbase/tests/charger-cjs.mjs";

const s = chargerLib("enService.js");

test("message de Chay : texte, reconnu par l'appli (et pas le message de bienvenue)", () => {
  const t = s.texteDemande("Hery Jean", "Pasteur");
  assert.match(t, /^Shalom Hery ! 🕊️/);
  assert.match(t, /la section « En service » de l'application, comme Pasteur\./);
  assert.match(t, /changer d'avis à tout moment/);
  assert.equal(estDemandeService(t), true);
  assert.equal(estDemandeService(s.texteDemande("", "")), true);
  assert.match(s.texteDemande("", ""), /^Shalom ! /);
  assert.equal(estDemandeService("Shalom Hery ! Bienvenue sur l'application"), false);
  assert.equal(estDemandeService(""), false);
});

test("serveur : compte associé, choix, profil visible", () => {
  assert.equal(s.compteChange("", "u1"), true);
  assert.equal(s.compteChange("u1", "u2"), true);
  assert.equal(s.compteChange("u1", "u1"), false);
  assert.equal(s.compteChange("u1", ""), false);
  assert.deepEqual(s.lireChoix({ disponible: true }), { ok: true, disponibilite: "disponible" });
  assert.deepEqual(s.lireChoix({ disponible: false }), { ok: true, disponibilite: "indisponible" });
  assert.equal(s.lireChoix({ disponible: "oui" }).ok, false);
  assert.equal(s.lireChoix(null).ok, false);
  const f = (d) => ({ user_id: "u1", disponibilite: d });
  assert.equal(s.profilVisible(f(""), { id: "u9", role: "user" }), false); // pas encore répondu : caché
  assert.equal(s.profilVisible(f("indisponible"), { id: "u9", role: "user" }), false);
  assert.equal(s.profilVisible(f("indisponible"), null), false);
  assert.equal(s.profilVisible(f("disponible"), { id: "u9", role: "user" }), true);
  assert.equal(s.profilVisible(f(""), { id: "u1", role: "user" }), true); // la personne elle-même
  assert.equal(s.profilVisible(f(""), { id: "a", role: "admin" }), true);
  assert.equal(s.profilVisible({ user_id: "" }, { role: "admin" }), false);
});

test("appli : carte d'une personne d'En service", () => {
  assert.equal(profilOuvrable({ user_id: "u1", disponibilite: "disponible" }), true);
  assert.equal(profilOuvrable({ disponibilite: "disponible" }), false); // user_id caché par le serveur
  assert.equal(profilOuvrable({ user_id: "u1", disponibilite: "" }), false);
  assert.equal(etatFiche({ user_id: "u1", disponibilite: "indisponible" }), "indisponible");
  assert.equal(etatFiche({}), "indisponible");
});

test("chiffres romains, références et titres", () => {
  assert.deepEqual([1, 2, 4, 6, 9, 14].map(romain), ["I", "II", "IV", "VI", "IX", "XIV"]);
  assert.match(routeReference("Genèse 1.1", "lsg"), /ref=GEN%201&verse=1/);
  assert.match(routeReference("Jean 14:6", "lsg"), /ref=JHN%2014&verse=6/);
  assert.match(routeReference("1 Corinthiens 6.19", "lsg"), /ref=1CO%206&verse=19/);
  assert.equal(routeReference("n'importe quoi", "lsg"), null);
  assert.deepEqual(listeReferences("Genèse 1.1, Romains 11.36; Jean 3.16"), ["Genèse 1.1", "Romains 11.36", "Jean 3.16"]);
  assert.deepEqual(decouperTitre("Déclaration de foi"), ["Déclarat", "ion", " de foi"]);
  assert.deepEqual(decouperTitre("En service"), ["En serv", "ice", ""]);
  assert.deepEqual(decouperTitre("Paix"), ["P", "aix", ""]);
  assert.deepEqual(decouperTitre("Oui"), ["Oui", "", ""]);
});

test("déclaration de foi depuis les blocs du site", () => {
  const blocs = [
    { page: "foi", type: "article", titre: "La Bible", texte: "Nous croyons…", reference: "2 Pierre 1.20", order: 2 },
    { page: "foi", type: "surtitre", texte: "Ce que nous croyons", order: 0 },
    { page: "foi", type: "article", titre: "Dieu créateur", texte: "Nous croyons que Dieu…", reference: "Genèse 1.1, Romains 11.36", order: 1 },
    { page: "foi", type: "intro", texte: "Six affirmations", order: 0 },
    { page: "foi", type: "citation", texte: "Je suis le chemin", reference: "Jean 14:6", order: 9 },
    { page: "apropos", type: "article", titre: "Autre", texte: "x" },
  ];
  const d = declarationDepuisBlocs(blocs);
  assert.equal(d.surtitre, "Ce que nous croyons");
  assert.equal(d.intro, "Six affirmations");
  assert.deepEqual(d.articles.map((a) => a.titre), ["Dieu créateur", "La Bible"]);
  assert.deepEqual(d.articles[0].refs, ["Genèse 1.1", "Romains 11.36"]);
  assert.deepEqual(d.citation, { texte: "Je suis le chemin", reference: "Jean 14:6" });
  assert.equal(declarationDepuisBlocs([]), null);
  assert.equal(declarationDepuisBlocs(null), null);
});

test("serveur : avant l'enregistrement, un compte associé ou retiré remet le choix à zéro", () => {
  const fiche = (avant, apres, dispo, neuf = false) => {
    const v = { user_id: apres, disponibilite: dispo };
    return { record: { isNew: () => neuf, original: () => ({ getString: () => avant }), getString: (k) => v[k], set: (k, x) => { v[k] = x; }, v } };
  };
  let e = fiche("", "u1", "disponible", true);
  assert.equal(s.avantSauvegarde(e), true); assert.equal(e.record.v.disponibilite, "");
  e = fiche("u1", "u1", "disponible");
  assert.equal(s.avantSauvegarde(e), false); assert.equal(e.record.v.disponibilite, "disponible"); // rien ne change
  e = fiche("u1", "u2", "disponible");
  assert.equal(s.avantSauvegarde(e), true); assert.equal(e.record.v.disponibilite, "");
  e = fiche("u1", "", "disponible");
  assert.equal(s.avantSauvegarde(e), false); assert.equal(e.record.v.disponibilite, "");
  assert.deepEqual(s.resume([]), { fiches: [], disponibilite: "" });
});
