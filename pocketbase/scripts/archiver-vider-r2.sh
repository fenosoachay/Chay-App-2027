#!/usr/bin/env bash
# Fin de R2 (Cloudflare), décembre 2026. Plus rien dans l'app n'utilise R2 (inventaire-r2.sh : TOTAL 0).
#   1. --archiver : copie de sécurité de TOUT le bucket R2 dans l'Object Storage OVH, dossier archive-r2/, en PRIVÉ
#                   (pas d'adresse publique), de serveur à serveur ; puis vérification fichier par fichier (même taille).
#   2. --vider SUPPRIMER-R2 : seulement si l'archive est complète (vérifiée À NOUVEAU juste avant) : supprime les
#                   fichiers du bucket R2 (définitif, pas de corbeille chez Cloudflare). Le bucket vide reste (gratuit).
#   --etat : taille de R2 et de l'archive OVH (lecture seule).
# Les accès (/etc/chay/pocketbase.env.avant-ovh pour R2, /etc/chay/pocketbase.env pour OVH) ne sont jamais affichés.
#
# Usage (sur le serveur, en root) :
#   systemd-run --unit=chay-archive-r2 bash /tmp/archiver-vider-r2.sh --archiver   puis journalctl -u chay-archive-r2
#   bash /tmp/archiver-vider-r2.sh --etat
#   bash /tmp/archiver-vider-r2.sh --vider SUPPRIMER-R2
set -uo pipefail

ENV_OVH=${ENV_OVH:-/etc/chay/pocketbase.env}
ENV_R2=${ENV_R2:-/etc/chay/pocketbase.env.avant-ovh}
ETAT=${ETAT:-/var/lib/chay-migration-r2}
DOSSIER=${DOSSIER:-archive-r2}
MARQUE="$ETAT/archive-verifiee"

mode=${1:-}
case "$mode" in --archiver|--etat|--vider) ;; *) echo "Usage : $0 --archiver | --etat | --vider SUPPRIMER-R2"; exit 2 ;; esac
command -v rclone >/dev/null || { echo "MANQUE_rclone"; exit 1; }
[ -r "$ENV_R2" ] && [ -r "$ENV_OVH" ] || { echo "CONFIG_INTROUVABLE"; exit 1; }
mkdir -p "$ETAT"; chmod 700 "$ETAT"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

export RCLONE_CONFIG=""
eval "$(set -a; . "$ENV_R2"; set +a
  printf 'export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare RCLONE_CONFIG_R2_REGION=auto RCLONE_CONFIG_R2_ENDPOINT=%q RCLONE_CONFIG_R2_ACCESS_KEY_ID=%q RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=%q\nR2_B=%q\n' "$R2_ENDPOINT" "$R2_ACCESS_KEY_ID" "$R2_SECRET_ACCESS_KEY" "$R2_BUCKET")"
eval "$(set -a; . "$ENV_OVH"; set +a
  printf 'export RCLONE_CONFIG_OVH_TYPE=s3 RCLONE_CONFIG_OVH_PROVIDER=Other RCLONE_CONFIG_OVH_REGION=%q RCLONE_CONFIG_OVH_ACL=private RCLONE_CONFIG_OVH_ENDPOINT=%q RCLONE_CONFIG_OVH_ACCESS_KEY_ID=%q RCLONE_CONFIG_OVH_SECRET_ACCESS_KEY=%q\nOVH_B=%q\nOVH_EP=%q\n' "${R2_REGION:-gra}" "$R2_ENDPOINT" "$R2_ACCESS_KEY_ID" "$R2_SECRET_ACCESS_KEY" "$R2_BUCKET" "$R2_ENDPOINT")"
[ -n "${R2_B:-}" ] && [ -n "${OVH_B:-}" ] || { echo "CONFIG_INCOMPLETE"; exit 1; }
case "$OVH_EP" in *ovh.net*) ;; *) echo "PAS_OVH : $ENV_OVH ne pointe pas vers OVH"; exit 1 ;; esac

SOURCE="r2:$R2_B"
CIBLE="ovh:$OVH_B/$DOSSIER"

taille() { timeout 600 rclone size "$1" 2>&1 | grep -E 'Total (objects|size)' | sed 's/^/  /'; }
# Chaque fichier de R2 est-il dans l'archive, avec la même taille ? (0 = oui)
verifier() { timeout 3600 rclone check "$SOURCE" "$CIBLE" --one-way --size-only --checkers 16 2>&1 | tail -5 | sed 's/^/  /'; return "${PIPESTATUS[0]}"; }

if [ "$mode" = "--etat" ]; then
  echo "R2 ($R2_B) :"; taille "$SOURCE"
  echo "Archive OVH ($OVH_B/$DOSSIER) :"; taille "$CIBLE"
  [ -s "$MARQUE" ] && echo "Archive vérifiée le : $(cat "$MARQUE")" || echo "Archive pas encore vérifiée."
  echo "ETAT_OK"
  exit 0
fi

exec 9>"$ETAT/verrou-archive"
flock -n 9 || { echo "DEJA_EN_COURS"; exit 1; }

if [ "$mode" = "--archiver" ]; then
  rm -f "$MARQUE"
  log "R2 avant copie :"; taille "$SOURCE"
  log "Copie R2 -> OVH ($OVH_B/$DOSSIER, privé)…"
  # Avancement toutes les minutes (une ligne) ; les erreurs éventuelles sont rattrapées par la vérification.
  rclone copy "$SOURCE" "$CIBLE" --transfers 4 --checkers 8 --s3-chunk-size 64M --retries 5 --low-level-retries 20 \
    --stats 60s --stats-one-line --stats-log-level NOTICE 2>&1 | grep -v 'Config file' || true
  log "Vérification fichier par fichier…"
  if verifier; then
    date '+%Y-%m-%d %H:%M:%S' > "$MARQUE"
    log "Archive OVH :"; taille "$CIBLE"
    log "ARCHIVE_R2_OK : tout R2 est copié chez OVH (vérifié). R2 n'a pas été touché."
  else
    log "ARCHIVE_R2_INCOMPLETE : relancez --archiver (les fichiers déjà copiés sont sautés). R2 n'a pas été touché."
    exit 1
  fi
  exit 0
fi

# --vider
[ "${2:-}" = "SUPPRIMER-R2" ] || { echo "Confirmation manquante : $0 --vider SUPPRIMER-R2"; exit 2; }
[ -s "$MARQUE" ] || { echo "ARCHIVE_NON_VERIFIEE : lancez d'abord --archiver jusqu'à ARCHIVE_R2_OK"; exit 1; }
log "Nouvelle vérification de l'archive avant suppression…"
if ! verifier; then
  rm -f "$MARQUE"
  echo "ARCHIVE_INCOMPLETE : rien n'a été supprimé. Relancez --archiver."
  exit 1
fi
log "Suppression des fichiers du bucket R2 $R2_B…"
timeout 3600 rclone delete "$SOURCE" --checkers 16 --retries 5 2>&1 | tail -5
log "R2 après suppression :"; taille "$SOURCE"
reste=$(timeout 600 rclone lsf "$SOURCE" -R --files-only 2>/dev/null | head -1)
if [ -z "$reste" ]; then
  log "VIDE_R2_OK : R2 est vide. L'archive reste chez OVH ($OVH_B/$DOSSIER, privé)."
else
  log "VIDE_R2_PARTIEL : il reste des fichiers ; relancez --vider SUPPRIMER-R2."
  exit 1
fi
