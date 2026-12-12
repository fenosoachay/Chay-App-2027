import React, { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { unzipSync, strFromU8 } from "fflate";
import { ChevronLeft, Download, List, Loader2, Type } from "lucide-react";
import { useBackHandler } from "@/hooks/useBackHandler";
import { cheminOpf, clePosition, docxEnHtml, formatLivre, lireOpf, odtEnHtml, resoudre, texteEnHtml } from "@/lib/liseuse";

// 1.4.17 : liseuse des livres recommandés (Multimédia › Article › Livres), « façon Wattpad » : tout le livre en
// continu, on fait défiler ; taille du texte et fond (sombre, sépia, clair) au choix ; la page reprend là où on
// s'était arrêté (ce téléphone). EPUB (avec ses images), Word, LibreOffice et texte ; PDF aussi, dans l'app
// (pages dessinées par pdf.js, copie locale /vendor/pdfjs, seulement quand elles sont à l'écran ; wasm/ et
// standard_fonts/ : images des PDF scannés (JPEG 2000, JBIG2) et polices non incluses, sinon la page reste blanche).

const THEMES = {
  sombre: { fond: "#111014", texte: "#e9e4da", titre: "#f5d37a", nom: "Sombre" },
  sepia: { fond: "#f3ead8", texte: "#3d3226", titre: "#8a5a17", nom: "Sépia" },
  clair: { fond: "#ffffff", texte: "#1f1f24", titre: "#5b3cc4", nom: "Clair" },
};
const TAILLES = [1, 1.12, 1.25, 1.4];
const REGLAGES = "chay_liseuse_reglages";

function lireReglages() {
  try { return { theme: "sombre", taille: 1, ...JSON.parse(localStorage.getItem(REGLAGES) || "{}") }; } catch { return { theme: "sombre", taille: 1 }; }
}

const TYPES_IMAGE = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp" };

/** EPUB -> [{ titre, html }] (images remplacées par des adresses locales ; liste des adresses à libérer). */
function epubEnChapitres(octets, urls) {
  const zip = unzipSync(octets);
  const opfChemin = cheminOpf(strFromU8(zip["META-INF/container.xml"] || new Uint8Array()));
  if (!opfChemin || !zip[opfChemin]) throw new Error("EPUB illisible (sommaire introuvable).");
  const { chapitres } = lireOpf(strFromU8(zip[opfChemin]), opfChemin);
  const imageUrl = (chemin) => {
    const octetsImg = zip[chemin];
    if (!octetsImg) return "";
    const u = URL.createObjectURL(new Blob([octetsImg], { type: TYPES_IMAGE[chemin.split(".").pop().toLowerCase()] || "image/*" }));
    urls.push(u);
    return u;
  };
  const parseur = new DOMParser();
  return chapitres.map(({ chemin }) => {
    const brut = zip[chemin] ? strFromU8(zip[chemin]) : "";
    // XHTML strict ; s'il est mal formé (ex. « &nbsp; »), lecture en HTML, plus tolérante.
    let doc = parseur.parseFromString(brut, "application/xhtml+xml");
    if (doc.querySelector("parsererror") || !doc.querySelector("body")) doc = parseur.parseFromString(brut, "text/html");
    const corps = doc.body || doc.querySelector("body");
    if (!corps) return { titre: "", html: "" };
    corps.querySelectorAll("img").forEach((img) => { img.setAttribute("src", imageUrl(resoudre(chemin, img.getAttribute("src")))); });
    corps.querySelectorAll("image").forEach((img) => {
      const href = img.getAttribute("xlink:href") || img.getAttribute("href");
      const u = imageUrl(resoudre(chemin, href));
      const remplacement = doc.createElement("img");
      remplacement.setAttribute("src", u);
      img.closest("svg")?.replaceWith(remplacement);
    });
    const titre = (corps.querySelector("h1, h2, h3")?.textContent || "").trim();
    return { titre, html: DOMPurify.sanitize(corps.innerHTML, { ADD_URI_SAFE_ATTR: ["src"], ALLOWED_URI_REGEXP: /^(blob:|https?:|#)/i }) };
  }).filter((c) => c.html.replace(/<[^>]+>/g, "").trim() || /<img/i.test(c.html));
}

async function chargerPdf(octets, docs) {
  const pdfjs = await import(/* @vite-ignore */ "/vendor/pdfjs/pdf.min.js");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
  const doc = await pdfjs.getDocument({ data: octets, isEvalSupported: false, wasmUrl: "/vendor/pdfjs/wasm/", standardFontDataUrl: "/vendor/pdfjs/standard_fonts/" }).promise;
  docs.push(doc);
  const premiere = (await doc.getPage(1)).getViewport({ scale: 1 });
  return [{ titre: "", pdf: doc, ratio: premiere.height / premiere.width }];
}

/** Une page de PDF : dessinée quand elle approche de l'écran, effacée quand elle s'en éloigne (mémoire). */
function PagePdf({ doc, numero, ratio, racine }) {
  const boite = useRef(null);
  const toile = useRef(null);
  const [hauteur, setHauteur] = useState(null); // vraie proportion, une fois la page lue
  useEffect(() => {
    const el = boite.current;
    if (!el) return undefined;
    let tache = null;
    let vivant = true;
    const dessiner = async () => {
      try {
        const page = await doc.getPage(numero);
        if (!vivant || !toile.current) return;
        const base = page.getViewport({ scale: 1 });
        setHauteur(base.height / base.width);
        const largeur = el.clientWidth || 360;
        const echelle = Math.min(3, (largeur / base.width) * Math.min(2, window.devicePixelRatio || 1));
        const vue = page.getViewport({ scale: echelle });
        const c = toile.current;
        c.width = Math.floor(vue.width);
        c.height = Math.floor(vue.height);
        tache = page.render({ canvasContext: c.getContext("2d"), viewport: vue });
        await tache.promise;
      } catch { /* page annulée ou illisible */ }
    };
    const effacer = () => {
      try { tache?.cancel(); } catch { /* ignoré */ }
      tache = null;
      if (toile.current) { toile.current.width = 0; toile.current.height = 0; }
    };
    const obs = new IntersectionObserver(([entree]) => { if (entree.isIntersecting) dessiner(); else effacer(); },
      { root: racine.current, rootMargin: "150% 0px" });
    obs.observe(el);
    return () => { vivant = false; obs.disconnect(); effacer(); };
  }, [doc, numero, racine]);
  return (
    <div ref={boite} className="relative mx-auto mb-3 w-full overflow-hidden rounded-md bg-white shadow-md" style={{ aspectRatio: `1 / ${hauteur || ratio}` }}>
      <canvas ref={toile} className="absolute inset-0 h-full w-full" aria-label={`Page ${numero}`} />
      <span className="absolute bottom-1 right-2 text-[10px] text-black/35">{numero}</span>
    </div>
  );
}

function verifierContenu(chapitres) {
  const vide = !chapitres.length || chapitres.every((c) => !c.pdf && !String(c.html || "").replace(/<[^>]+>/g, "").trim() && !/<img/i.test(c.html || ""));
  if (vide) throw new Error("Ce livre semble vide ou dans un format illisible. Utilisez « Télécharger » pour l'ouvrir dans une autre application.");
  return chapitres;
}

async function chargerLivre(livre, urls, docs) {
  const format = formatLivre(livre.fichier_nom || livre.fichier_url);
  const r = await fetch(livre.fichier_url);
  if (!r.ok) throw new Error(`Téléchargement impossible (HTTP ${r.status}).`);
  const octets = new Uint8Array(await r.arrayBuffer());
  if (format === "pdf") return chargerPdf(octets, docs);
  if (format === "epub") return epubEnChapitres(octets, urls);
  if (format === "docx" || format === "odt") {
    const zip = unzipSync(octets, { filter: (f) => f.name === "word/document.xml" || f.name === "content.xml" });
    const html = zip["word/document.xml"] ? docxEnHtml(strFromU8(zip["word/document.xml"])) : odtEnHtml(strFromU8(zip["content.xml"] || new Uint8Array()));
    return [{ titre: "", html }];
  }
  let texte;
  try { texte = new globalThis.TextDecoder("utf-8", { fatal: true }).decode(octets); } catch { texte = new globalThis.TextDecoder("windows-1252").decode(octets); }
  return [{ titre: "", html: texteEnHtml(texte) }];
}

export default function LiseuseLivre({ livre, onClose, onTelecharger }) {
  const [chapitres, setChapitres] = useState(null);
  const [erreur, setErreur] = useState("");
  const [reglages, setReglages] = useState(lireReglages);
  const [panneau, setPanneau] = useState("");
  const [progression, setProgression] = useState(0);
  const zone = useRef(null);
  const refsChapitres = useRef([]);
  useBackHandler(true, onClose);

  useEffect(() => {
    const urls = [];
    const docs = [];
    let actif = true;
    chargerLivre(livre, urls, docs)
      .then(verifierContenu)
      .then((c) => { if (actif) setChapitres(c); })
      .catch((e) => { if (actif) setErreur(e?.message || "Livre illisible."); });
    return () => { actif = false; urls.forEach((u) => URL.revokeObjectURL(u)); docs.forEach((d) => { try { d.destroy(); } catch { /* ignoré */ } }); };
  }, [livre.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reprendre la lecture là où on s'était arrêté.
  useEffect(() => {
    if (!chapitres || !zone.current) return;
    const f = Number(localStorage.getItem(clePosition(livre.id))) || 0;
    requestAnimationFrame(() => {
      const el = zone.current;
      if (el) el.scrollTop = f * (el.scrollHeight - el.clientHeight);
    });
  }, [chapitres, livre.id]);

  useEffect(() => { try { localStorage.setItem(REGLAGES, JSON.stringify(reglages)); } catch { /* ce téléphone seulement */ } }, [reglages]);

  const surDefilement = () => {
    const el = zone.current;
    if (!el) return;
    const f = el.scrollHeight > el.clientHeight ? el.scrollTop / (el.scrollHeight - el.clientHeight) : 0;
    setProgression(f);
    try { localStorage.setItem(clePosition(livre.id), String(Math.round(f * 1000) / 1000)); } catch { /* ignore */ }
  };

  const theme = THEMES[reglages.theme] || THEMES.sombre;
  const sommaire = useMemo(() => (chapitres || []).map((c, i) => ({ i, titre: c.titre || `Partie ${i + 1}` })), [chapitres]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col" style={{ background: theme.fond, color: theme.texte }} role="dialog" aria-label={`Lecture : ${livre.title}`}>
      <div className="h-0.5 w-full bg-black/10"><div className="h-full bg-[#f5b93a] transition-[width]" style={{ width: `${Math.round(progression * 100)}%` }} /></div>
      <header className="flex shrink-0 items-center gap-1 px-2 pb-2" style={{ paddingTop: "max(0.5rem, var(--sa-top, 0px))" }}>
        <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/10" aria-label="Fermer le livre"><ChevronLeft className="h-6 w-6" /></button>
        <p className="min-w-0 flex-1 truncate text-center font-[Poppins] text-sm font-bold">{livre.title}</p>
        {sommaire.length > 1 && (
          <button type="button" onClick={() => setPanneau((p) => (p === "sommaire" ? "" : "sommaire"))} className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/10" aria-label="Sommaire"><List className="h-5 w-5" /></button>
        )}
        <button type="button" onClick={() => setPanneau((p) => (p === "texte" ? "" : "texte"))} className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/10" aria-label="Taille et fond"><Type className="h-5 w-5" /></button>
        <button type="button" onClick={onTelecharger} className="grid h-10 w-10 place-items-center rounded-full hover:bg-black/10" aria-label="Télécharger le livre"><Download className="h-5 w-5" /></button>
      </header>

      {panneau === "texte" && (
        <div className="mx-3 mb-2 flex flex-wrap items-center gap-1.5 rounded-2xl bg-black/10 p-2 text-sm">
          {TAILLES.map((t, i) => (
            <button key={t} type="button" onClick={() => setReglages((r) => ({ ...r, taille: t }))}
              className={`rounded-full px-2.5 py-1 font-bold ${reglages.taille === t ? "bg-[#f5b93a] text-[#1a1206]" : ""}`} style={{ fontSize: `${0.75 + i * 0.12}rem` }}>A</button>
          ))}
          <span className="mx-1 h-5 w-px bg-current opacity-20" />
          {Object.entries(THEMES).map(([cle, th]) => (
            <button key={cle} type="button" onClick={() => setReglages((r) => ({ ...r, theme: cle }))}
              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${reglages.theme === cle ? "border-[#f5b93a]" : "border-transparent"}`} style={{ background: th.fond, color: th.texte }}>{th.nom}</button>
          ))}
        </div>
      )}
      {panneau === "sommaire" && (
        <div className="mx-3 mb-2 max-h-60 overflow-y-auto rounded-2xl bg-black/10 p-2 text-sm">
          {sommaire.map((s) => (
            <button key={s.i} type="button" className="block w-full truncate rounded-lg px-2 py-1.5 text-left hover:bg-black/10"
              onClick={() => { refsChapitres.current[s.i]?.scrollIntoView({ behavior: "smooth", block: "start" }); setPanneau(""); }}>{s.titre}</button>
          ))}
        </div>
      )}

      <div ref={zone} onScroll={surDefilement} className="min-h-0 flex-1 overflow-auto overscroll-contain">
        {erreur ? (
          <p className="mx-auto max-w-md px-6 py-16 text-center text-sm">{erreur}</p>
        ) : !chapitres ? (
          <div className="py-24 text-center"><Loader2 className="mx-auto h-7 w-7 animate-spin" /><p className="mt-3 text-sm opacity-70">Ouverture du livre…</p></div>
        ) : chapitres[0]?.pdf ? (
          // PDF : pages en continu ; « A » agrandit la page (on la fait glisser sur le côté si elle dépasse).
          <div key={reglages.taille} className="mx-auto px-2 pb-24 pt-3" style={{ width: `${Math.round(reglages.taille * 100)}%`, maxWidth: `${Math.round(reglages.taille * 56)}rem` }}>
            {Array.from({ length: chapitres[0].pdf.numPages }, (_, i) => (
              <PagePdf key={i} doc={chapitres[0].pdf} numero={i + 1} ratio={chapitres[0].ratio} racine={zone} />
            ))}
            <p className="mt-8 text-center font-[Poppins] text-xs opacity-60">— Fin —</p>
          </div>
        ) : (
          <article className="chay-liseuse mx-auto max-w-2xl px-5 pb-24 pt-4 font-lecture leading-[1.85]" style={{ fontSize: `${1.06 * reglages.taille}rem`, "--titre": theme.titre }}>
            {chapitres.map((c, i) => (
              <section key={i} ref={(el) => { refsChapitres.current[i] = el; }} className={i ? "mt-10 pt-8" : ""}
                style={i ? { borderTop: `1px solid ${theme.titre}33` } : undefined} dangerouslySetInnerHTML={{ __html: c.html }} />
            ))}
            <p className="mt-12 text-center font-[Poppins] text-xs opacity-60">— Fin —</p>
          </article>
        )}
      </div>
    </div>
  );
}
