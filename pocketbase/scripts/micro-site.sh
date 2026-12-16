#!/usr/bin/env bash
# 1.4.26 — Appels et messages vocaux dans le navigateur (membres.chay.fr) : la configuration Caddy envoyait
# « Permissions-Policy: camera=(), microphone=() », qui interdit au navigateur le micro et la caméra pour le site
# (« NotAllowedError : Permission denied » sans question). On les autorise pour le site lui-même seulement (self) ;
# les autres règles (géolocalisation, paiement, USB) ne changent pas.
# Copie de chaque fichier modifié gardée à côté ; Caddyfile vérifié avant rechargement, ancienne version remise s'il
# est invalide. Relançable sans risque.
# Usage (sur le serveur) : sudo bash /tmp/chay/micro-site.sh
set -euo pipefail

AVANT='camera=(), microphone=()'
APRES='camera=(self), microphone=(self)'

[ "$(id -u)" -eq 0 ] || { echo "A lancer avec sudo."; exit 1; }
mapfile -t FICHIERS < <(grep -rlsF "$AVANT" /etc/caddy || true)
if [ "${#FICHIERS[@]}" -eq 0 ]; then
  if grep -rqsF "$APRES" /etc/caddy; then echo "MICRO_SITE_DEJA_OK"; exit 0; fi
  echo "Regle Permissions-Policy introuvable dans /etc/caddy : rien modifie."; exit 1
fi

DATE=$(date +%Y%m%d-%H%M)
for f in "${FICHIERS[@]}"; do
  cp "$f" "$f.avant-micro-$DATE"
  sed -i "s#camera=(), microphone=()#camera=(self), microphone=(self)#g" "$f"
  echo "Modifie : $f"
done

if caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  systemctl reload caddy
  sleep 1
  echo "En-tete envoye maintenant :"
  curl -sI https://membres.chay.fr/ | grep -i '^permissions-policy' || true
  echo "MICRO_SITE_OK"
else
  for f in "${FICHIERS[@]}"; do cp "$f.avant-micro-$DATE" "$f"; done
  echo "ATTENTION : configuration invalide, anciens fichiers remis."
  exit 1
fi
