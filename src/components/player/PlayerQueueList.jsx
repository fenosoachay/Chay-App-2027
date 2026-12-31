import React from "react";

// File « à suivre » : la vidéo en cours est surlignée ; toucher un titre lance cette vidéo (si `onSelect`).
export default function PlayerQueueList({ queue = [], index = 0, onSelect }) {
  if (queue.length < 2) return null;
  return (
    <div className="mx-auto mb-2 w-full max-w-5xl">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-white/50">À suivre</p>
      <ul className="max-h-32 space-y-1 overflow-y-auto pr-1">
        {queue.map((item, i) => (
          <li
            key={item.id || i}
            ref={i === index ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
          >
            <button
              type="button"
              disabled={!onSelect || i === index}
              onClick={() => onSelect?.(i)}
              aria-current={i === index ? "true" : undefined}
              aria-label={`Lire : ${item.title || "vidéo"}`}
              className={`flex w-full items-center gap-2 rounded-lg p-1.5 text-left text-sm transition enabled:hover:bg-white/10 ${
                i === index ? "bg-white/15 font-bold" : "text-white/70"
              }`}
            >
              {/* 1.4.36 : toujours une case d'image (miniature, sinon secours, sinon case vide) : la liste reste alignée. */}
              {item.artwork ? (
                <img
                  src={item.artwork}
                  alt=""
                  onError={(e) => { if (item.artworkSecours && e.currentTarget.src !== item.artworkSecours) e.currentTarget.src = item.artworkSecours; else e.currentTarget.style.visibility = "hidden"; }}
                  className="h-8 w-14 shrink-0 rounded bg-white/10 object-cover"
                />
              ) : (
                <span className="h-8 w-14 shrink-0 rounded bg-white/10" aria-hidden="true" />
              )}
              <span className="min-w-0 truncate">{item.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
