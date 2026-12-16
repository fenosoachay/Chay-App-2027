#!/usr/bin/env bash
# 1.4.25 (lot A) — LiveKit prévient PocketBase quand un membre entre ou quitte un appel (webhook signé), pour que
# l'appel se termine même si l'app a été fermée ou a perdu le réseau. Aucun secret affiché ni écrit ailleurs.
# Usage (sur le serveur, quand personne n'est en appel : LiveKit redémarre) :
#   sudo bash /tmp/chay/configurer-webhook-livekit.sh
set -euo pipefail

CONF=/etc/chay/livekit.yaml
ENV_PB=/etc/chay/pocketbase.env
URL=http://127.0.0.1:8090/api/chay/livekit

[ "$(id -u)" -eq 0 ] || { echo "A lancer avec sudo."; exit 1; }
[ -f "$CONF" ] || { echo "$CONF absent : LiveKit n'est pas installe."; exit 1; }

if grep -q '^webhook:' "$CONF"; then
  echo "Webhook deja present dans $CONF."
else
  CLE=$(grep '^LIVEKIT_API_KEY=' "$ENV_PB" | tail -1 | cut -d= -f2-)
  [ -n "$CLE" ] || { echo "Cle LiveKit introuvable dans $ENV_PB."; exit 1; }
  cp -a "$CONF" "$CONF.avant-$(date +%Y%m%d-%H%M)"
  printf '\nwebhook:\n  api_key: %s\n  urls:\n    - %s\n' "$CLE" "$URL" >> "$CONF"
  echo "Webhook ajoute (copie de l'ancienne configuration gardee a cote)."
fi
systemctl restart livekit
sleep 2
if systemctl is-active --quiet livekit; then
  echo "WEBHOOK_LIVEKIT_OK"
else
  echo "ATTENTION : LiveKit ne tourne pas. Journal :"
  journalctl -u livekit -n 30 --no-pager
  exit 1
fi
