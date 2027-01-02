import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLE_TAILLE_POLICE, TAILLES_POLICE, appliquerTaillePolice, enregistrerTaillePolice, lireTaillePolice, normaliserTaille } from "./taillePolice.js";

const lire = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const faux = () => {
  const m = new Map();
  const html = { style: {}, dataset: {} };
  return { storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, doc: { documentElement: html }, html, m };
};

test("100 % à 150 % par paliers de 5 %, enregistré sur l'appareil, appliqué à la racine", () => {
  assert.deepEqual(TAILLES_POLICE, [100, 105, 110, 115, 120, 125, 130, 135, 140, 145, 150]);
  assert.equal(normaliserTaille("135"), 135);
  assert.equal(normaliserTaille(175), 150);
  assert.equal(normaliserTaille(90), 100);
  const f = faux();
  assert.equal(lireTaillePolice(f.storage), 100);
  assert.equal(enregistrerTaillePolice(150, f.storage, f.doc), 150);
  assert.equal(f.m.get(CLE_TAILLE_POLICE), "150");
  // 1.4.38 : seulement le texte de lecture (--chay-lecture) ; la racine reste à 100 %.
  assert.equal(f.html.style.fontSize, "");
  assert.equal(f.html.dataset.police, "150");
  assert.equal("policeGrande" in f.html.dataset, false);
  appliquerTaillePolice(125, f.doc);
  assert.equal(f.html.style.fontSize, "");
  appliquerTaillePolice(100, f.doc);
  assert.equal(f.html.style.fontSize, "");
  assert.equal(lireTaillePolice({ getItem: () => { throw new Error("bloqué"); } }), 100);
});

test("avant le premier rendu (public/demarrage.js) et réglage dans Paramètres > Affichage", () => {
  const html = lire("public/demarrage.js");
  assert.match(html, /localStorage\.getItem\("chay-taille-police"\)/);
  assert.match(html, /t = t >= 150 \? 150 : Math\.round\(t \/ 5\) \* 5;/);
  assert.match(html, /setProperty\("--chay-lecture", String\(t \/ 100\)\)/); // 1.4.38 : texte de lecture seul
  assert.match(html, /window\.chayEchelleAffichage = function/); // 1.4.38 : taille d'affichage du téléphone annulée
  const d = lire("src/components/settings/DisplaySection.jsx");
  assert.match(d, /Taille du texte/);
  assert.match(d, /onChange=\{\(e\) => setTaille\(enregistrerTaillePolice\(e\.target\.value\)\)\}/);
  assert.match(d, /step=\{5\}/);
  assert.match(d, /aria-pressed=\{value === o\}/);
});

test("utilisable à 200 % : plus de tailles de texte en px, titres et rangées qui passent à la ligne, barres d'icônes plafonnées", () => {
  const fichiers = [];
  const parcourir = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) parcourir(p);
      else if (/\.(jsx?|css)$/.test(e.name) && !e.name.includes(".test.")) fichiers.push(p);
    }
  };
  parcourir(fileURLToPath(new URL("..", import.meta.url)));
  const enPx = fichiers.filter((f) => /text-\[\d+px\]/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(enPx, []);
  const css = lire("src/index.css");
  assert.match(css, /html\[data-police-grande\] h1,/);
  assert.match(css, /html\[data-police-grande\] \.flex:not\(\.flex-col\):not\(\[data-barre-icones\]\):not\(\[data-rangee-fixe\]\) \{\s*flex-wrap: wrap;/);
  assert.match(css, /> \.flex-1 \{\s*min-width: min\(60vw, 100%\);/);
  assert.match(css, /width: clamp\(40px, 11vw, 56px\);/);
  assert.equal((lire("src/components/Layout.jsx").match(/data-barre-icones className=/g) || []).length, 3);
});

test("1.4.38 : le réglage agrandit seulement le texte de lecture (Bible, articles, paroles)", async () => {
  const { appliquerTaillePolice: appliquer } = await import("./taillePolice.js");
  const props = {};
  const html = { style: { fontSize: "", setProperty: (k, v) => { props[k] = v; }, removeProperty: (k) => { delete props[k]; } }, dataset: {} };
  appliquer(130, { documentElement: html });
  assert.equal(props["--chay-lecture"], "1.3");
  assert.equal(html.style.fontSize, "");
  appliquer(100, { documentElement: html });
  assert.equal("--chay-lecture" in props, false);
  const css = lire("src/index.css");
  assert.match(css, /\.texte-lecture \{ zoom: var\(--chay-lecture, 1\); \}/);
  for (const f of ["src/components/bible/BibleReader.jsx", "src/components/media/ArticleCard.jsx", "src/components/media/ParolesCard.jsx"]) {
    assert.match(lire(f), /texte-lecture/, f);
  }
  assert.match(lire("android/app/src/main/java/io/chay/app/MainActivity.java"), /DENSITY_DEVICE_STABLE/);
});
