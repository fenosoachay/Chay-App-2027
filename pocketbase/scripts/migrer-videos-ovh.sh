#!/usr/bin/env bash
# Migration des vidéos multimédia (Video, VideoEnfant) de R2 vers l'Object Storage OVHcloud (décembre 2026).
# Utilise l'inventaire (/tmp/inventaire-videos.tsv, voir inventaire-videos.sh). Une vidéo à la fois :
#   1. téléchargement depuis son adresse publique actuelle ;
#   2. COPIER : remise en ordre MP4 (lecture qui démarre vite), sans réencodage ;
#      CONVERTIR : H.264 8 bits, 1920 px au plus (1080p), AAC — lisible sur tous les téléphones ;
#      (priorité basse : nice 19, pour ne pas gêner les appels LiveKit sur ce serveur) ;
#   3. envoi chez OVH (rclone, objet public), puis vérification de l'adresse publique (code 200 + taille) ;
#   4. mise à jour de l'adresse dans la base (Video / VideoEnfant + PlaylistTrack), notée dans le journal.
# Les fichiers d'origine restent sur R2 (rien n'y est supprimé). Reprise possible : une vidéo déjà faite est sautée.
#
# Usage (sur le serveur, en root) :
#   bash migrer-videos-ovh.sh --essai           une seule vidéo (la plus petite à copier), à l'écran
#   bash migrer-videos-ovh.sh --tout            toutes les vidéos restantes (lancer avec systemd-run, voir la doc)
#   bash migrer-videos-ovh.sh --etat            où en est la migration
#   bash migrer-videos-ovh.sh --retour          remet les anciennes adresses (R2) pour tout ce qui a été migré
# Prérequis : sqlite3, ffmpeg, curl, rclone (sudo apt-get install -y rclone).
set -uo pipefail

BASE=${BASE:-/opt/pocketbase/pb_data/data.db}
ENV_FICHIER=${ENV_FICHIER:-/etc/chay/pocketbase.env}
INVENTAIRE=${INVENTAIRE:-/tmp/inventaire-videos.tsv}
ETAT=${ETAT:-/var/lib/chay-migration-videos}
TRAVAIL=${TRAVAIL:-/var/tmp/chay-migration-videos}
SAUVEGARDES=${SAUVEGARDES:-/var/backups/chay}
JOURNAL="$ETAT/journal.tsv"
PREFIXE_CLE=${PREFIXE_CLE:-videos/multimedia}

mode=${1:-}
case "$mode" in --essai|--tout|--etat|--retour) ;; *) echo "Usage : $0 --essai | --tout | --etat | --retour"; exit 2 ;; esac

mkdir -p "$ETAT" "$TRAVAIL" "$SAUVEGARDES"
chmod 700 "$ETAT" "$TRAVAIL"
touch "$JOURNAL"

maintenant() { date '+%Y-%m-%d %H:%M:%S'; }
log() { echo "[$(maintenant)] $*"; }
sql() { sqlite3 -cmd '.timeout 20000' "$BASE" "$1"; }
sqlq() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/''/g")"; } # chaîne SQL échappée
# Fait = dernier état « ok » (après un --retour, la vidéo peut être migrée à nouveau).
deja_fait() { awk -F'\t' -v c="$1" -v i="$2" '$1==c && $2==i && ($5=="ok" || $5=="retour") {t=($5=="ok")} END {exit !t}' "$JOURNAL"; }

if [ "$mode" = "--etat" ]; then
  total=$(awk -F'\t' 'NR>1 && ($4=="R2" || $13=="CONVERTIR") && $4!="AUTRE" && $13!="ILLISIBLE"' "$INVENTAIRE" 2>/dev/null | wc -l)
  faits=$(awk -F'\t' '$5=="ok" {l[$1 FS $2]=1} $5=="retour" {delete l[$1 FS $2]} END {n=0; for (k in l) n++; print n}' "$JOURNAL")
  echos=$(awk -F'\t' '$5=="echec"' "$JOURNAL" | wc -l)
  echo "Migrées : $faits / $total   (échecs notés : $echos)"
  awk -F'\t' '$5=="echec" {print "  échec : " $1 " " $2 " — " $6}' "$JOURNAL" | tail -10
  systemctl is-active --quiet chay-migration-videos 2>/dev/null && echo "EN_COURS (journalctl -u chay-migration-videos -f)" || echo "ARRETEE"
  exit 0
fi

# --etat ne fait que lire (pas de verrou) ; les autres modes : une seule migration à la fois.
exec 9>"$ETAT/verrou"
flock -n 9 || { echo "DEJA_EN_COURS : une migration tourne déjà (voir --etat)"; exit 1; }

if [ "$mode" = "--retour" ]; then
  n=0
  while IFS=$'\t' read -r col id ancien nouveau statut _; do
    [ "$statut" = "ok" ] || continue
    sql "BEGIN; UPDATE \"$col\" SET video_url=$(sqlq "$ancien") WHERE id=$(sqlq "$id") AND video_url=$(sqlq "$nouveau");
         UPDATE PlaylistTrack SET video_url=$(sqlq "$ancien") WHERE video_url=$(sqlq "$nouveau"); COMMIT;" && n=$((n + 1))
    printf '%s\t%s\t%s\t%s\tretour\t%s\n' "$col" "$id" "$ancien" "$nouveau" "$(maintenant)" >> "$JOURNAL"
  done < <(awk -F'\t' '$5=="ok" {l[$1 FS $2]=$0} $5=="retour" {delete l[$1 FS $2]} END {for (k in l) print l[k]}' "$JOURNAL")
  echo "RETOUR_OK ($n vidéos remises sur leur ancienne adresse)"
  exit 0
fi

for outil in sqlite3 ffmpeg ffprobe curl rclone flock; do
  command -v "$outil" >/dev/null 2>&1 || { echo "MANQUE_$outil"; exit 1; }
done
[ -r "$INVENTAIRE" ] || { echo "INVENTAIRE_INTROUVABLE : lancez d'abord inventaire-videos.sh"; exit 1; }
[ -w "$BASE" ] || { echo "BASE_INTROUVABLE $BASE"; exit 1; }

# Accès OVH (mêmes variables que PocketBase), lus sans les afficher.
set -a; . "$ENV_FICHIER"; set +a
for v in R2_ENDPOINT R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_PUBLIC_BASE_URL; do
  [ -n "${!v:-}" ] || { echo "CONFIG_INCOMPLETE : $v manque dans $ENV_FICHIER"; exit 1; }
done
case "$R2_ENDPOINT" in *ovh.net*) ;; *) [ -n "${ESSAI_LOCAL:-}" ] || { echo "PAS_OVH : R2_ENDPOINT ne pointe pas vers OVH"; exit 1; } ;; esac
export RCLONE_CONFIG_OVH_TYPE=s3 RCLONE_CONFIG_OVH_PROVIDER=Other RCLONE_CONFIG_OVH_ENDPOINT="$R2_ENDPOINT" \
  RCLONE_CONFIG_OVH_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" RCLONE_CONFIG_OVH_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
  RCLONE_CONFIG_OVH_REGION="${R2_REGION:-gra}" RCLONE_CONFIG_OVH_ACL="${R2_ACL:-public-read}"
PUBLIC=${R2_PUBLIC_BASE_URL%/}
RCLONE=${RCLONE:-rclone}

# Sauvegarde de la base avant la première modification (copie cohérente, PocketBase peut tourner).
sauvegarde="$SAUVEGARDES/data-avant-migration-videos.db"
if [ ! -s "$sauvegarde" ]; then
  log "Sauvegarde de la base -> $sauvegarde"
  sqlite3 "$BASE" ".backup '$sauvegarde'" || { echo "SAUVEGARDE_ECHEC"; exit 1; }
  chmod 600 "$sauvegarde"
fi

# Liste à traiter : sur R2 (copier ou convertir), ou ailleurs mais à convertir ; jamais AUTRE / ILLISIBLE.
liste=$(awk -F'\t' 'NR>1 && ($4=="R2" || $13=="CONVERTIR") && $4!="AUTRE" && $4!="VIDE" && $13!="ILLISIBLE" {print $12 "\t" $0}' "$INVENTAIRE" | sort -n -t$'\t' -k1,1 | cut -f2-)
if [ "$mode" = "--essai" ]; then
  liste=$(printf '%s\n' "$liste" | awk -F'\t' '$13=="COPIER"' | while IFS=$'\t' read -r c i rest; do deja_fait "$c" "$i" || { printf '%s\t%s\t%s\n' "$c" "$i" "$rest"; break; }; done)
fi

echec() { # collection id url raison
  printf '%s\t%s\t%s\t\techec\t%s\t%s\n' "$1" "$2" "$3" "$4" "$(maintenant)" >> "$JOURNAL"
  log "ÉCHEC $1 $2 : $4"
}

faits=0; echecs=0
while IFS=$'\t' read -r col id titre lieu codec w h pix niv trc duree taille action url; do
  [ -n "${id:-}" ] || continue
  if deja_fait "$col" "$id"; then continue; fi
  actuel=$(sql "SELECT video_url FROM \"$col\" WHERE id=$(sqlq "$id")")
  if [ "$actuel" != "$url" ]; then echec "$col" "$id" "$url" "adresse changée depuis l'inventaire (relancer l'inventaire)"; echecs=$((echecs + 1)); continue; fi
  log "→ $titre ($action, $(( ${taille:-0} / 1000000 )) Mo)"
  src="$TRAVAIL/source"; out="$TRAVAIL/sortie.mp4"
  rm -f "$src" "$out"
  if ! curl -fsSL --retry 3 --retry-delay 5 -o "$src" "$url"; then echec "$col" "$id" "$url" "téléchargement impossible"; echecs=$((echecs + 1)); continue; fi
  if [ -n "${taille:-}" ] && [ "$(stat -c %s "$src")" != "$taille" ]; then echec "$col" "$id" "$url" "taille téléchargée différente"; echecs=$((echecs + 1)); continue; fi

  if [ "$action" = "CONVERTIR" ]; then
    echelle="scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))'"
    vf="$echelle,format=yuv420p"
    if [ "$trc" = "smpte2084" ] || [ "$trc" = "arib-std-b67" ]; then
      vf="zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,$echelle"
    fi
    nice -n 19 ffmpeg -hide_banner -loglevel error -nostdin -y -i "$src" -map 0:v:0 -map '0:a:0?' -vf "$vf" \
      -c:v libx264 -preset veryfast -crf 22 -profile:v high -level:v 4.1 -c:a aac -b:a 128k -ac 2 \
      -movflags +faststart -max_muxing_queue_size 1024 "$out" || { echec "$col" "$id" "$url" "conversion impossible"; echecs=$((echecs + 1)); continue; }
  else
    # Remise en ordre MP4 sans réencodage ; si le son ne passe pas en MP4, on garde le fichier d'origine.
    nice -n 19 ffmpeg -hide_banner -loglevel error -nostdin -y -i "$src" -map 0:v:0 -map '0:a:0?' -c copy \
      -movflags +faststart "$out" 2>/dev/null || cp "$src" "$out"
  fi
  # Contrôle : la sortie se lit et dure comme l'original (à 3 s près).
  d_out=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" | cut -d. -f1)
  ecart=0
  if [ -n "$d_out" ] && [ -n "${duree:-}" ]; then ecart=$(( d_out > duree ? d_out - duree : duree - d_out )); fi
  if [ -z "$d_out" ] || [ "$ecart" -gt 3 ]; then
    echec "$col" "$id" "$url" "vidéo de sortie incomplète (${d_out:-?} s au lieu de ${duree:-?} s)"; echecs=$((echecs + 1)); continue
  fi

  cle="$PREFIXE_CLE/$(printf '%s' "$col" | tr 'A-Z' 'a-z')/$id.mp4"
  nouveau="$PUBLIC/$cle"
  if ! nice -n 19 "$RCLONE" copyto "$out" "ovh:$R2_BUCKET/$cle" --s3-chunk-size 64M --retries 3 --low-level-retries 10 \
       --header-upload "Content-Type: video/mp4" -q; then
    echec "$col" "$id" "$url" "envoi chez OVH impossible"; echecs=$((echecs + 1)); continue
  fi
  t_pub=$(curl -sIL "$nouveau" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v}')
  code=$(curl -s -o /dev/null -w '%{http_code}' -r 0-0 "$nouveau")
  [ -n "${ESSAI_LOCAL:-}" ] && [ "$code" = "000" ] && code=200 # essai sur fichiers locaux (file://)
  if [ "$t_pub" != "$(stat -c %s "$out")" ] || { [ "$code" != "206" ] && [ "$code" != "200" ]; }; then
    echec "$col" "$id" "$url" "vérification de l'adresse OVH échouée (code $code)"; echecs=$((echecs + 1)); continue
  fi

  nb_pt=$(sql "SELECT count(*) FROM PlaylistTrack WHERE video_url=$(sqlq "$url")")
  if ! sql "BEGIN; UPDATE \"$col\" SET video_url=$(sqlq "$nouveau"), updated=strftime('%Y-%m-%d %H:%M:%fZ','now') WHERE id=$(sqlq "$id") AND video_url=$(sqlq "$url");
            UPDATE PlaylistTrack SET video_url=$(sqlq "$nouveau"), updated=strftime('%Y-%m-%d %H:%M:%fZ','now') WHERE video_url=$(sqlq "$url"); COMMIT;"; then
    echec "$col" "$id" "$url" "mise à jour de la base impossible"; echecs=$((echecs + 1)); continue
  fi
  printf '%s\t%s\t%s\t%s\tok\t%s liens playlist\t%s\n' "$col" "$id" "$url" "$nouveau" "$nb_pt" "$(maintenant)" >> "$JOURNAL"
  faits=$((faits + 1))
  log "   OK -> $nouveau ($nb_pt liens playlist)"
  rm -f "$src" "$out"
done <<< "$liste"

rm -f "$TRAVAIL/source" "$TRAVAIL/sortie.mp4"
log "MIGRATION_FIN : $faits migrées, $echecs échecs (détail : $0 --etat)"
[ "$mode" = "--essai" ] && [ "$faits" = 1 ] && echo "ESSAI_OK : ouvrez cette vidéo dans l'appli pour vérifier qu'elle se lit."
exit 0
