export function isUnreadIncomingMessage(message, userId) {
  return Boolean(
    isRenderableMessage(message) &&
    message &&
      userId &&
      message.sender_id !== userId &&
      !(message.read_by || []).includes(userId)
  );
}

export function isRenderableMessage(message) {
  if (!message) return false;
  if (message.image_url) return true;
  // 1.3.35 : message vocal, vidéo, document, fichier.
  if (message.piece_jointe && typeof message.piece_jointe === "object" && message.piece_jointe.url) return true;
  const text = typeof message.text === "string"
    ? message.text.trim()
    : String(message.text ?? "").trim();
  return Boolean(text && text !== "0");
}

export function countUnreadMessages(messages, userId) {
  return (Array.isArray(messages) ? messages : []).filter((message) =>
    isUnreadIncomingMessage(message, userId)
  ).length;
}

/**
 * 1.4.21 : messages d'une conversation = ceux chargés pour elle seule (historique) + ceux du chargement global et
 * du temps réel (plus récents, prioritaires). Sans doublon, du plus ancien au plus récent.
 */
export function fusionMessages(recents, historique) {
  const parId = new Map();
  for (const m of Array.isArray(historique) ? historique : []) if (m?.id && isRenderableMessage(m)) parId.set(m.id, m);
  for (const m of Array.isArray(recents) ? recents : []) if (m?.id) parId.set(m.id, m);
  return Array.from(parId.values()).sort(
    (a, b) => new Date(a.created_date || 0).getTime() - new Date(b.created_date || 0).getTime(),
  );
}

export function groupMessagesByConversation(messages) {
  const grouped = {};
  for (const message of Array.isArray(messages) ? messages : []) {
    if (!message?.conversation_id || !isRenderableMessage(message)) continue;
    (grouped[message.conversation_id] ||= []).push(message);
  }
  Object.values(grouped).forEach((items) =>
    items.sort(
      (left, right) =>
        new Date(left.created_date || 0).getTime() -
        new Date(right.created_date || 0).getTime()
    )
  );
  return grouped;
}

export function canShowMessageNotification(user, prefs) {
  return (
    user?.in_app_messages !== false &&
    prefs?.notifications_enabled !== false &&
    prefs?.notif_messages !== false
  );
}
