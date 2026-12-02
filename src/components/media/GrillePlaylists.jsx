import React from "react";
import PlaylistCover from "@/components/media/PlaylistCover";
import ListeTriable from "@/components/media/ListeTriable";

/** Arrondi des vignettes de playlists (environ 18 % du côté, proche des icônes Android). */
export const COINS_VIGNETTE = "rounded-[18%] ring-1 ring-black/5";

/**
 * Grille de playlists ou de sous-playlists, au style de Musique (couverture carrée + nom).
 * En réorganisation (admin, cadenas ouvert) : liste à glisser, même mécanisme que la réorganisation YouTube.
 */
/**
 * Nom sous une vignette. Décembre 2026 : jamais trop petit ni coupé (« Reconnaissance », « Les réformateurs »
 * étaient réduits à 9 px). Sur téléphone, 3 vignettes par rangée au lieu de 4 : chaque nom a la place d'un mot
 * long à une taille lisible ; deux lignes au plus, mots jamais coupés, lignes équilibrées. Seuls les mots de plus
 * de 15 lettres sont un peu réduits.
 */
function NomPlaylist({ nom }) {
  const plusLong = Math.max(0, ...String(nom || "").split(/\s+/).map((m) => m.length));
  const taille = plusLong > 15 ? "text-[0.8125rem]" : "text-[0.9375rem]";
  return (
    <div className={`-mx-1 font-bold ${taille} leading-tight line-clamp-2 [overflow-wrap:normal] [word-break:normal] [hyphens:none] [text-wrap:balance]`}>
      {nom}
    </div>
  );
}

export default function GrillePlaylists({ id, items, reorganiser = false, onReorder, onOuvrir }) {
  if (reorganiser) {
    return (
      <ListeTriable
        id={id}
        items={items}
        onReorder={onReorder}
        renderRow={(p) => (
          <>
            <PlaylistCover playlist={p} className="h-10 w-10 shrink-0 rounded-[10px]" />
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.name}</span>
          </>
        )}
      />
    );
  }
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
      {items.map((p) => (
        <div key={p.id} className="relative group w-full p-1 text-center transition-transform duration-150 select-none hover:-translate-y-1">
          <button type="button" onClick={() => onOuvrir(p)} className="w-full text-center">
            {/* Carré à coins légèrement arrondis, comme une icône d'application Android. */}
            <PlaylistCover playlist={p} className={`mx-auto aspect-square w-full mb-1.5 ${COINS_VIGNETTE}`} />
            <NomPlaylist nom={p.name} />
            {/* 1.4.8 : description de la playlist visible dès la grille (2 lignes ; en entier une fois ouverte). */}
            {String(p.description || "").trim() && (
              <p className="-mx-1 mt-0.5 line-clamp-2 break-words text-[0.75rem] leading-snug text-foreground/55">{String(p.description).trim()}</p>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}
