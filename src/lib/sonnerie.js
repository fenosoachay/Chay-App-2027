// 1.4.19 — Sonneries des appels jouées par l'app ouverte.
//   entrante  : sonnerie Chay (public/sons/chay-sonnerie.mp3, en boucle) + vibration ; deux notes Web Audio
//               si la lecture est refusée
//   sortante  : tonalité d'attente européenne (440 Hz, 1,5 s toutes les 5 s)
let ctx = null;
let lecteur = null;
let minuteur = null;

function contexte() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  if (!ctx) ctx = new C();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function note(freq, debut, duree, volume = 0.18) {
  const c = contexte();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.value = freq;
  const t = c.currentTime + debut;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.02);
  g.gain.setValueAtTime(volume, t + duree - 0.03);
  g.gain.linearRampToValueAtTime(0, t + duree);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + duree + 0.05);
}

export function arreterSonnerie() {
  if (minuteur) clearInterval(minuteur);
  minuteur = null;
  if (lecteur) { lecteur.pause(); lecteur.currentTime = 0; }
  try { navigator.vibrate?.(0); } catch { /* sans vibreur */ }
}

export function sonnerieEntrante() {
  arreterSonnerie();
  const vibrer = () => { try { navigator.vibrate?.([400, 200, 400]); } catch { /* sans vibreur */ } };
  const notes = () => { for (let i = 0; i < 2; i++) { note(880, i * 0.5, 0.2); note(660, i * 0.5 + 0.22, 0.2); } };
  vibrer();
  minuteur = setInterval(vibrer, 2500);
  if (!lecteur) { lecteur = new window.Audio("/sons/chay-sonnerie.mp3"); lecteur.loop = true; }
  lecteur.play().catch(() => {
    // Lecture refusée (navigateur sans geste récent) : deux notes en boucle.
    if (!minuteur) return;
    notes();
    clearInterval(minuteur);
    minuteur = setInterval(() => { notes(); vibrer(); }, 2500);
  });
}

export function sonnerieSortante() {
  arreterSonnerie();
  const motif = () => note(440, 0, 1.5, 0.08);
  motif();
  minuteur = setInterval(motif, 5000);
}

// ── 1.4.18 : petits sons d'appel, façon Messenger (Web Audio, rien à télécharger) ──────────────────────────
let minuteurAttente = null;

/** Appel connecté : deux notes montantes. */
export function sonConnecte() {
  note(660, 0, 0.12, 0.14);
  note(990, 0.13, 0.18, 0.14);
}

/** Fin d'appel : deux notes descendantes. */
export function sonFin() {
  note(880, 0, 0.13, 0.3);
  note(660, 0.14, 0.13, 0.3);
  note(440, 0.28, 0.32, 0.3);
  try { navigator.vibrate?.([40, 60, 40]); } catch { /* sans vibreur */ }
}

/** Occupé / pas de réponse : trois bips courts. */
export function sonOccupe() {
  for (let i = 0; i < 3; i++) note(480, i * 0.42, 0.24, 0.12);
}

/** Appel en attente (pendant un appel) : deux bips discrets toutes les 3 s, jusqu'à arreterAttente(). */
export function bipsAttente() {
  arreterAttente();
  const motif = () => { note(1020, 0, 0.09, 0.09); note(1020, 0.18, 0.09, 0.09); };
  motif();
  minuteurAttente = setInterval(motif, 3000);
}

export function arreterAttente() {
  if (minuteurAttente) clearInterval(minuteurAttente);
  minuteurAttente = null;
}
