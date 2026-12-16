#!/bin/bash
# 1.4.22 — Installe ou met à jour le service courriel de Chay (docs/COURRIEL.md).
# Fichiers copiés au préalable dans /tmp/chay/courriel-chay (scp). Lancer : sudo bash /tmp/chay/installer-courriel.sh
# Le secret partagé COURRIEL_SECRET est créé ici (jamais affiché) et écrit dans /etc/chay/courriel.env et
# /etc/chay/pocketbase.env. Les mots de passe des boîtes et COURRIEL_MEMBRES sont ajoutés à la main (nano).
set -euo pipefail
SRC=/tmp/chay/courriel-chay
DEST=/opt/chay/courriel-chay

id chay-courriel >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin chay-courriel
mkdir -p "$DEST"
install -m 644 "$SRC/serveur.mjs" "$SRC/smtp.mjs" "$SRC/entrant.mjs" "$SRC/package.json" "$DEST/"
install -m 644 "$SRC/chay-courriel.service" /etc/systemd/system/chay-courriel.service
# Fichiers venus de Windows : fins de ligne CRLF retirées (systemd ne les accepte pas).
sed -i 's/\r$//' "$DEST"/*.mjs "$DEST/package.json" /etc/systemd/system/chay-courriel.service
(cd "$DEST" && npm install --omit=dev --no-audit --no-fund --loglevel=error)
chmod -R a+rX "$DEST"

[ -f /etc/chay/courriel.env ] || install -m 600 -o root -g root /dev/null /etc/chay/courriel.env
if ! grep -q '^COURRIEL_SECRET=' /etc/chay/courriel.env; then
  S=$(openssl rand -hex 32)
  echo "COURRIEL_SECRET=$S" >> /etc/chay/courriel.env
  sed -i '/^COURRIEL_SECRET=/d' /etc/chay/pocketbase.env
  echo "COURRIEL_SECRET=$S" >> /etc/chay/pocketbase.env
  unset S
fi
grep -q '^PB_URL=' /etc/chay/courriel.env || echo 'PB_URL=http://127.0.0.1:8090' >> /etc/chay/courriel.env
grep -q '^COURRIEL_URL=' /etc/chay/pocketbase.env || echo 'COURRIEL_URL=http://127.0.0.1:8093' >> /etc/chay/pocketbase.env

systemctl daemon-reload
systemctl enable chay-courriel >/dev/null 2>&1
systemctl restart chay-courriel
systemctl restart pocketbase
sleep 2
if systemctl is-active --quiet chay-courriel && systemctl is-active --quiet pocketbase; then echo COURRIEL_INSTALLE; else echo COURRIEL_ERREUR; fi
