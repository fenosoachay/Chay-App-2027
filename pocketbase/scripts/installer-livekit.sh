#!/usr/bin/env bash
# 1.4.19 — Installe LiveKit (serveur d'appels audio/vidéo, open source) sur le serveur Chay, derrière Caddy.
# - binaire officiel (GitHub livekit/livekit), empreinte SHA-256 vérifiée ;
# - service systemd « livekit » (utilisateur dédié, sans droits) ;
# - clés générées ICI, sur le serveur : écrites seulement dans /etc/chay (jamais affichées, jamais dans git) ;
# - Caddy : https://rtc.chay.fr -> 127.0.0.1:7880 (signalisation) ; média en direct sur 7881/tcp, 3478/udp (TURN)
#   et 50000-60000/udp.
# Relançable sans risque : ne régénère pas des clés déjà présentes, n'ajoute pas deux fois le bloc Caddy.
# Usage (sur le serveur) : sudo bash /tmp/chay/installer-livekit.sh
set -euo pipefail

DOMAINE=rtc.chay.fr
CONF=/etc/chay/livekit.yaml
ENV_PB=/etc/chay/pocketbase.env
CADDY=/etc/caddy/Caddyfile
BIN=/usr/local/bin/livekit-server

[ "$(id -u)" -eq 0 ] || { echo "A lancer avec sudo."; exit 1; }
[ "$(uname -m)" = "x86_64" ] || { echo "Architecture inattendue : $(uname -m)"; exit 1; }
command -v curl >/dev/null || { echo "curl manquant : sudo apt install -y curl"; exit 1; }
mkdir -p /etc/chay

# 1. Binaire officiel, dernière version, empreinte vérifiée.
if [ ! -x "$BIN" ]; then
  # réponse lue en entier d'abord (un « grep -m1 » dans un tuyau coupe curl et arrête le script avec pipefail)
  JSON=$(curl -fsSL https://api.github.com/repos/livekit/livekit/releases/latest)
  TAG=""
  if [[ $JSON =~ \"tag_name\":[[:space:]]*\"v([^\"]+)\" ]]; then TAG=${BASH_REMATCH[1]}; fi
  [ -n "$TAG" ] || { echo "Version LiveKit introuvable."; exit 1; }
  TMP=$(mktemp -d)
  BASE="https://github.com/livekit/livekit/releases/download/v$TAG"
  FICHIER="livekit_${TAG}_linux_amd64.tar.gz"
  curl -fsSL -o "$TMP/$FICHIER" "$BASE/$FICHIER"
  curl -fsSL -o "$TMP/checksums.txt" "$BASE/checksums.txt"
  (cd "$TMP" && grep " $FICHIER\$" checksums.txt | sha256sum -c -) || { echo "Empreinte invalide : arret."; rm -rf "$TMP"; exit 1; }
  tar -xzf "$TMP/$FICHIER" -C "$TMP" livekit-server
  install -m 0755 "$TMP/livekit-server" "$BIN"
  rm -rf "$TMP"
  echo "LiveKit $TAG installe."
else
  echo "LiveKit deja installe : $($BIN --version 2>/dev/null || true)"
fi

# 2. Utilisateur système sans droits.
id livekit >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin livekit

# 3. Clés (générées une seule fois) + configuration.
if ! grep -q '^LIVEKIT_API_SECRET=.' "$ENV_PB" 2>/dev/null; then
  CLE="API$(openssl rand -hex 6)"
  SECRET=$(openssl rand -hex 32)
  # le fichier doit finir par un retour à la ligne, sinon la 1re ligne se collerait à la précédente
  if [ -s "$ENV_PB" ] && [ -n "$(tail -c1 "$ENV_PB")" ]; then echo >> "$ENV_PB"; fi
  {
    echo "LIVEKIT_API_KEY=$CLE"
    echo "LIVEKIT_API_SECRET=$SECRET"
    echo "LIVEKIT_URL=wss://$DOMAINE"
  } >> "$ENV_PB"
  echo "Cles LiveKit creees (dans $ENV_PB, non affichees)."
fi
CLE=$(grep '^LIVEKIT_API_KEY=' "$ENV_PB" | tail -1 | cut -d= -f2-)
SECRET=$(grep '^LIVEKIT_API_SECRET=' "$ENV_PB" | tail -1 | cut -d= -f2-)
umask 027
cat > "$CONF" <<EOF
port: 7880
rtc:
  tcp_port: 7881
  port_range_start: 50000
  port_range_end: 60000
  use_external_ip: true
turn:
  enabled: true
  udp_port: 3478
  domain: $DOMAINE
room:
  empty_timeout: 120
  departure_timeout: 20
keys:
  $CLE: $SECRET
webhook:
  api_key: $CLE
  urls:
    - http://127.0.0.1:8090/api/chay/livekit
logging:
  level: info
EOF
chown root:livekit "$CONF"
chmod 640 "$CONF"
umask 022

# 4. Service systemd.
cat > /etc/systemd/system/livekit.service <<EOF
[Unit]
Description=LiveKit (appels Chay)
After=network-online.target
Wants=network-online.target

[Service]
User=livekit
Group=livekit
ExecStart=$BIN --config $CONF
Restart=always
RestartSec=3
LimitNOFILE=500000
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now livekit
systemctl restart livekit

# 5. Pare-feu (seulement s'il est actif) : jamais 7880, qui reste derrière Caddy.
if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then
  ufw allow 7881/tcp >/dev/null
  ufw allow 3478/udp >/dev/null
  ufw allow 50000:60000/udp >/dev/null
  echo "Pare-feu : ports des appels ouverts."
fi

# 6. Caddy : rtc.chay.fr -> LiveKit (certificat HTTPS automatique).
if ! grep -q "^$DOMAINE" "$CADDY"; then
  cp "$CADDY" "$CADDY.avant-livekit-$(date +%Y%m%d-%H%M)"
  printf '\n%s {\n\treverse_proxy 127.0.0.1:7880\n}\n' "$DOMAINE" >> "$CADDY"
  if caddy validate --config "$CADDY" --adapter caddyfile >/dev/null 2>&1; then
    systemctl reload caddy
    echo "Caddy : $DOMAINE ajoute."
  else
    cp "$(ls -t "$CADDY".avant-livekit-* | head -1)" "$CADDY"
    echo "ATTENTION : Caddyfile invalide, ancien fichier remis."; exit 1
  fi
fi

# 7. PocketBase relit ses variables (clés pour créer les jetons d'appel).
systemctl restart pocketbase
sleep 3
if systemctl is-active --quiet livekit && systemctl is-active --quiet pocketbase; then
  echo "LIVEKIT_OK"
else
  echo "ATTENTION : un service ne tourne pas. Journal :"
  journalctl -u livekit -n 30 --no-pager
  exit 1
fi
