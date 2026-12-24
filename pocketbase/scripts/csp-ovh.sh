#!/usr/bin/env bash
# 24/12/2026 — Autorise l'Object Storage OVHcloud (conteneur chay-medias, Gravelines) dans la CSP du site
# (connect-src) : l'app web envoie les gros fichiers directement au conteneur (URL présignées). Sans ça, le navigateur
# bloque l'envoi (« Failed to fetch »), même si le CORS du conteneur est bon. La lecture (img-src, media-src https:)
# était déjà permise. Copie de chaque fichier modifié gardée à côté ; Caddyfile vérifié avant rechargement, ancienne
# version remise s'il est invalide. Relançable sans risque.
# Usage (depuis le PC) :
#   scp pocketbase\scripts\csp-ovh.sh chay:/tmp/
#   ssh -t chay 'sed -i s/\\r$// /tmp/csp-ovh.sh && sudo bash /tmp/csp-ovh.sh'
set -euo pipefail

MOTIF="connect-src 'self' https://api.chay.fr "
AJOUT="connect-src 'self' https://api.chay.fr https://s3.gra.io.cloud.ovh.net https://chay-medias.s3.gra.io.cloud.ovh.net "

[ "$(id -u)" -eq 0 ] || { echo "A lancer avec sudo."; exit 1; }
if grep -rqs 'https://s3.gra.io.cloud.ovh.net' /etc/caddy; then echo "CSP_OVH_DEJA_OK"; exit 0; fi
mapfile -t FICHIERS < <(grep -rls --exclude='*.avant-*' "$MOTIF" /etc/caddy || true)
[ "${#FICHIERS[@]}" -ge 1 ] || { echo "Regle connect-src introuvable dans /etc/caddy : rien modifie."; exit 1; }

DATE=$(date +%Y%m%d-%H%M)
for f in "${FICHIERS[@]}"; do
  cp "$f" "$f.avant-csp-ovh-$DATE"
  sed -i "s#$MOTIF#$AJOUT#g" "$f"
  echo "Modifie : $f"
done

if caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  systemctl reload caddy
  echo "CSP_OVH_OK"
else
  for f in "${FICHIERS[@]}"; do cp "$f.avant-csp-ovh-$DATE" "$f"; done
  echo "ATTENTION : configuration invalide, anciens fichiers remis."
  exit 1
fi
