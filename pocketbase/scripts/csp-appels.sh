#!/usr/bin/env bash
# 1.4.19 — Autorise le serveur d'appels (rtc.chay.fr, LiveKit) dans la CSP du site (connect-src), dans la
# configuration Caddy. Copie de chaque fichier modifié gardée à côté ; Caddyfile vérifié avant rechargement,
# ancienne version remise s'il est invalide. Relançable sans risque.
# Usage (sur le serveur) : sudo bash /tmp/chay/csp-appels.sh
set -euo pipefail

MOTIF="connect-src 'self' https://api.chay.fr "
AJOUT="connect-src 'self' https://api.chay.fr https://rtc.chay.fr wss://rtc.chay.fr "

[ "$(id -u)" -eq 0 ] || { echo "A lancer avec sudo."; exit 1; }
if grep -rqs 'wss://rtc.chay.fr' /etc/caddy; then echo "CSP_DEJA_OK"; exit 0; fi
mapfile -t FICHIERS < <(grep -rls "$MOTIF" /etc/caddy || true)
[ "${#FICHIERS[@]}" -ge 1 ] || { echo "Regle connect-src introuvable dans /etc/caddy : rien modifie."; exit 1; }

DATE=$(date +%Y%m%d-%H%M)
for f in "${FICHIERS[@]}"; do
  cp "$f" "$f.avant-csp-appels-$DATE"
  sed -i "s#$MOTIF#$AJOUT#g" "$f"
  echo "Modifie : $f"
done

if caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  systemctl reload caddy
  echo "CSP_OK"
else
  for f in "${FICHIERS[@]}"; do cp "$f.avant-csp-appels-$DATE" "$f"; done
  echo "ATTENTION : configuration invalide, anciens fichiers remis."
  exit 1
fi
