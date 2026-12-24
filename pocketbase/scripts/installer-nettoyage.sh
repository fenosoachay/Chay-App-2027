#!/usr/bin/env bash
# Installe un nettoyage quotidien sur le serveur (cron.daily) : chaque mise en ligne du site garde une copie complète
# de l'ancien site (/srv/chay-app/dist.precedent-<date>, ~100 Mo), chaque envoi de hooks l'ancien dossier
# (/opt/pocketbase/pb_hooks.avant-<date>). Le 24/12/2026, 206 copies du site occupaient 14 Go sur 38.
# On garde les 3 plus récentes de chaque (retour arrière toujours possible), le reste est supprimé.
# Le site en ligne (/srv/chay-app/dist) et les hooks en service (/opt/pocketbase/pb_hooks) ne sont jamais touchés.
# Aucun secret ici.
# Usage (depuis le PC) :
#   scp pocketbase\scripts\installer-nettoyage.sh chay:/tmp/
#   ssh -t chay 'sed -i s/\\r$// /tmp/installer-nettoyage.sh && sudo bash /tmp/installer-nettoyage.sh'
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "A lancer avec sudo."; exit 1; }

CRON=/etc/cron.daily/chay-nettoyage
cat > "$CRON" <<'SCRIPT'
#!/usr/bin/env bash
# Chay : ne garder que les 3 dernières copies de secours du site et des hooks (voir installer-nettoyage.sh).
set -u
garder3() {
  # $1 : dossier, $2 : début du nom. Noms datés (AAAA-MM-JJ-HHMM ou AAAAMMJJ-HHMM) : l'ordre alphabétique est l'ordre des dates.
  cd "$1" 2>/dev/null || return 0
  ls -1d "$2"* 2>/dev/null | sort | head -n -3 | while IFS= read -r d; do
    case "$d" in "$2"?*) rm -rf -- "$1/$d" ;; esac
  done
}
garder3 /srv/chay-app dist.precedent-
garder3 /opt/pocketbase pb_hooks.avant-
SCRIPT
chmod 755 "$CRON"
"$CRON"
echo "Copies du site gardees :"; ls -1d /srv/chay-app/dist.precedent-* 2>/dev/null || true
echo "Copies des hooks gardees :"; ls -1d /opt/pocketbase/pb_hooks.avant-* 2>/dev/null || true
df -h /
echo NETTOYAGE_OK
