// 1.4.35 : ranger un contenu : « Playlist », puis « Sous-playlist », puis « Sous-sous-playlist » (ce 3e menu
// n'apparaît que si la sous-playlist choisie en a). La valeur du champ (playlist_id) = le niveau le plus profond choisi.
import React from "react";
import { cheminPlaylist } from "@/lib/playlistsArbre";

const cls = "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
const NOMS = ["Playlist", "Sous-playlist", "Sous-sous-playlist"];

export default function ChampPlaylistCascade({ arbre = [], value, onChange }) {
  const chemin = cheminPlaylist(arbre, value);
  // Menus à afficher : le 1er toujours ; le suivant si le niveau choisi a des enfants.
  const niveaux = [{ options: arbre, choisi: chemin[0] }];
  for (let i = 0; i < chemin.length && i < NOMS.length - 1; i++) {
    if ((chemin[i].sous || []).length) niveaux.push({ options: chemin[i].sous, choisi: chemin[i + 1], parent: chemin[i] });
  }
  return (
    <div className="space-y-2">
      {niveaux.map((n, i) => (
        <div key={i}>
          {i > 0 && <label htmlFor={`playlist-niveau-${i}`} className="mb-1 block text-xs font-bold text-foreground/70">{NOMS[i]}</label>}
          <select
            id={`playlist-niveau-${i}`}
            aria-label={NOMS[i]}
            value={n.choisi?.id || ""}
            onChange={(e) => onChange(e.target.value || n.parent?.id || "")}
            className={cls}
          >
            <option value="">{i === 0 ? "— Choisir une playlist —" : `— Aucune (directement dans « ${n.parent.name} ») —`}</option>
            {n.options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      ))}
    </div>
  );
}
