export const OVERLAY_HISTORY_KEY = "chayOverlay";

export function createOverlayHistoryState(state) {
  const currentState =
    state && typeof state === "object" && !Array.isArray(state) ? state : {};
  const currentIndex = Number.isInteger(currentState.idx) ? currentState.idx : 0;

  return {
    ...currentState,
    [OVERLAY_HISTORY_KEY]: true,
    idx: currentIndex + 1,
  };
}

export function hasInAppHistory(state) {
  return Number.isInteger(state?.idx) && state.idx > 0;
}

export function hasNavigationOrigin(state, originKey) {
  return state?.usr?.[originKey] === true;
}

export function getBackAction({ hasOverlay, hasHistory, isNative, isPlaying }) {
  if (hasOverlay) return "close-overlay";
  if (hasHistory) return "navigate-back";
  if (isNative && isPlaying) return "minimize-app";
  return "fallback";
}

/**
 * 1.4.28 : retour depuis une conversation ouverte AILLEURS que dans la liste (notification, profil, accueil…) : on
 * revient à la liste des messages, comme la flèche de l'app (avant : page précédente, souvent l'accueil). Une
 * conversation ouverte depuis la liste (origine chayConversation) revient normalement en arrière. Sinon : null.
 */
export function retourConversation(pathname, search = "", state = null) {
  if (pathname !== "/messages" || !new URLSearchParams(search).has("c")) return null;
  return hasNavigationOrigin(state, "chayConversation") ? null : "/messages";
}

export function getBackFallback(pathname, search = "") {
  const params = new URLSearchParams(search);
  if (
    (pathname === "/media" && params.has("cat")) ||
    (pathname === "/bible" && (params.has("view") || params.has("ref"))) ||
    (pathname === "/messages" && params.has("c")) ||
    (pathname === "/games" && params.has("game"))
  ) {
    return pathname;
  }
  return "/";
}
