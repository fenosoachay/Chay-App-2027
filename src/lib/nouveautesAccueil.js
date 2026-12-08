// 1.4.15 : choix des contenus du widget Préc. / Nouv. de l'accueil (fonction pure, testée).
const ATTENTION = "Chay attire ton attention sur";

/**
 * Publications candidates, de la plus récente à la plus ancienne : types multimédia seulement, « autre » seulement
 * s'il désigne un contenu, et un même contenu une seule fois (sa notification manuelle « Chay attire ton
 * attention… » ne le double pas).
 */
export function choisirCandidats(liste, types) {
  const vus = new Set();
  const out = [];
  for (const c of Array.isArray(liste) ? liste : []) {
    if (!c || !types.includes(c.type)) continue;
    if (c.type === "autre" && !c.resource_id) continue;
    if (String(c.description || "").startsWith(ATTENTION) && c.resource_id && vus.has(`${c.resource_type}:${c.resource_id}`)) continue;
    const cle = c.resource_id ? `${c.resource_type}:${c.resource_id}` : `content:${c.id}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    out.push(c);
  }
  return out;
}
