import { base44 } from "@/api/base44Client";

// 1.4.32 : « lu » écrit par le serveur (fonction marquerLus : toute la conversation, anciens messages compris,
// sans effacer les autres lecteurs). Serveur pas encore à jour : l'ancienne méthode, message par message.
export async function marquerConversationLue(conversationId, messagesNonLus, userId) {
  if (!conversationId || !userId) return;
  try {
    await base44.functions.invoke("marquerLus", { conversation_id: conversationId });
    return;
  } catch { /* ancien serveur : on continue */ }
  for (const m of messagesNonLus || []) {
    if (!m?.id || (m.read_by || []).includes(userId)) continue;
    await base44.entities.Message.update(m.id, { read_by: [...(m.read_by || []), userId] }).catch(() => {});
  }
}
