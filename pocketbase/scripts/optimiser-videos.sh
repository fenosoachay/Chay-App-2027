#!/usr/bin/env bash
# Vidéos du multimédia qui démarrent lentement (décembre 2026, 1.4.36) — d'après diagnostic-videos.sh :
#   ALLEGER  : vidéo trop lourde pour un téléphone (plus de 4 Mb/s, ex. 28 Mb/s) : réencodée en H.264, 1080p au
#              plus, débit plafonné à 3,5 Mb/s, index au début (qualité très proche à l'écran d'un téléphone) ;
#   REMETTRE : index de lecture (« moov ») à la fin du fichier : remis au début, SANS réencodage (aucune perte).
# Une vidéo à la fois, la plus petite d'abord : téléchargement, traitement (priorité basse : nice 19, pour ne pas
# gêner les appels), contrôles (durée identique, index au début), envoi chez OVH sous une NOUVELLE adresse,
# vérification, puis remplacement de l'adresse (Video / VideoEnfant + PlaylistTrack). L'ancien fichier reste chez
# OVH : --retour remet les anciennes adresses. Sauvegarde de la base avant la première modification.
#
# Usage (sur le serveur, en root) :
#   bash optimiser-videos.sh --liste    ce qui serait fait (LECTURE SEULE)
#   bash optimiser-videos.sh --essai    une seule vidéo (la plus petite à REMETTRE), à l'écran
#   systemd-run --unit=chay-optimiser-videos bash optimiser-videos.sh --tout     toutes (journalctl -u …)
#   bash optimiser-videos.sh --etat     où en est le travail
#   bash optimiser-videos.sh --retour   remet les anciennes adresses
# Prérequis : sqlite3, ffmpeg, ffprobe, curl, rclone, flock.
set -uo pipefail

BASE=${BASE:-/opt/pocketbase/pb_data/data.db}
ENV_FICHIER=${ENV_FICHIER:-/etc/chay/pocketbase.env}
ETAT=${ETAT:-/var/lib/chay-optimiser-videos}
TRAVAIL=${TRAVAIL:-/var/tmp/chay-optimiser-videos}
SAUVEGARDES=${SAUVEGARDES:-/var/backups/chay}
JOURNAL="$ETAT/journal.tsv"
PREFIXE_CLE=${PREFIXE_CLE:-videos/multimedia-optimisees}
DEBIT_MAX=${DEBIT_MAX:-4000000}       # au-delà : ALLEGER
DEBIT_LECTURE=${DEBIT_LECTURE:-3500000}

mode=${1:-}
case "$mode" in --liste|--essai|--tout|--etat|--retour) ;; *) echo "Usage : $0 --liste | --essai | --tout | --etat | --retour"; exit 2 ;; esac
mkdir -p "$ETAT" "$TRAVAIL" "$SAUVEGARDES"; chmod 700 "$ETAT" "$TRAVAIL"; touch "$JOURNAL"

maintenant() { date '+%Y-%m-%d %H:%M:%S'; }
log() { echo "[$(maintenant)] $*"; }
sql() { sqlite3 -cmd '.timeout 20000' "$BASE" "$1" </dev/null; }
sqlr() { sqlite3 -readonly -separator $'\t' -cmd '.timeout 20000' "$BASE" "$1" </dev/null; }
sqlq() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/''/g")"; }
deja_fait() { awk -F'\t' -v c="$1" -v i="$2" '$1==c && $2==i && ($5=="ok" || $5=="retour") {t=($5=="ok")} END {exit !t}' "$JOURNAL"; }
echecs_de() { awk -F'\t' -v c="$1" -v i="$2" '$1==c && $2==i && $5=="echec"' "$JOURNAL" | wc -l; }

# Index « moov » au début ? Lit les en-têtes des boîtes MP4 de haut niveau (fichier local ou adresse http).
lire_octets() { # source debut longueur -> hexadécimal
  case "$1" in
    http*) curl -s --max-time 20 -r "$2-$(($2 + $3 - 1))" "$1" | od -An -tx1 -N"$3" | tr -d ' \n' ;;
    *) dd if="$1" bs=1 skip="$2" count="$3" 2>/dev/null | od -An -tx1 | tr -d ' \n' ;;
  esac
}
position_moov() {
  local src=$1 pos=0 i=0 h taille type
  while [ $i -lt 12 ]; do
    h=$(lire_octets "$src" "$pos" 16)
    [ ${#h} -ge 16 ] || { echo "?"; return; }
    taille=$((16#${h:0:8})); type=${h:8:8}
    [ "$taille" -eq 1 ] && taille=$((16#${h:16:16}))
    case "$type" in 6d6f6f76) echo "debut"; return ;; 6d646174) echo "fin"; return ;; esac
    [ "$taille" -ge 8 ] || { echo "?"; return; }
    pos=$((pos + taille)); i=$((i + 1))
  done
  echo "?"
}

if [ "$mode" = "--etat" ]; then
  faits=$(awk -F'\t' '$5=="ok" {l[$1 FS $2]=1} $5=="retour" {delete l[$1 FS $2]} END {n=0; for (k in l) n++; print n}' "$JOURNAL")
  echo "Optimisées : $faits   (échecs notés : $(awk -F'\t' '$5=="echec"' "$JOURNAL" | wc -l))"
  awk -F'\t' '$5=="ok" {print "  ok : " $1 " " $2 " — " $6}' "$JOURNAL" | tail -8
  awk -F'\t' '$5=="echec" {print "  échec : " $1 " " $2 " — " $6}' "$JOURNAL" | tail -5
  systemctl is-active --quiet chay-optimiser-videos 2>/dev/null && echo "EN_COURS (journalctl -u chay-optimiser-videos -f)" || echo "ARRETE"
  exit 0
fi

for outil in sqlite3 ffmpeg ffprobe curl rclone flock od dd; do command -v "$outil" >/dev/null 2>&1 || { echo "MANQUE_$outil"; exit 1; }; done
set -a; . "$ENV_FICHIER"; set +a
for v in R2_ENDPOINT R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_PUBLIC_BASE_URL; do
  [ -n "${!v:-}" ] || { echo "CONFIG_INCOMPLETE : $v manque dans $ENV_FICHIER"; exit 1; }
done
case "$R2_ENDPOINT" in *ovh.net*) ;; *) [ -n "${ESSAI_LOCAL:-}" ] || { echo "PAS_OVH : R2_ENDPOINT ne pointe pas vers OVH"; exit 1; } ;; esac
PUBLIC=${R2_PUBLIC_BASE_URL%/}

# Inventaire : collection, id, titre, adresse, octets, durée, débit, action.
inventaire() {
  for col in Video VideoEnfant; do
    sqlr "SELECT id, replace(replace(substr(title,1,40),char(9),' '),char(10),' '), video_url FROM \"$col\" WHERE video_url LIKE 'http%';" | while IFS=$'\t' read -r id titre url; do
      case "$url" in "$PUBLIC"/*) ;; *) continue ;; esac # seulement nos fichiers chez OVH
      deja_fait "$col" "$id" && continue
      [ "$(echecs_de "$col" "$id")" -ge 2 ] && continue
      info=$(timeout 40 ffprobe </dev/null -v error -show_entries format=duration,bit_rate,size -of default=nw=1 "$url" 2>/dev/null)
      duree=$(echo "$info" | awk -F= '$1=="duration"{print int($2)}'); debit=$(echo "$info" | awk -F= '$1=="bit_rate"{print $2+0}'); octets=$(echo "$info" | awk -F= '$1=="size"{print $2+0}')
      [ -n "$duree" ] && [ "${duree:-0}" -gt 0 ] || continue
      action=""
      if [ "${debit:-0}" -gt "$DEBIT_MAX" ]; then action=ALLEGER
      elif [ "$(position_moov "$url")" = "fin" ]; then action=REMETTRE; fi
      [ -n "$action" ] && printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "${octets:-0}" "$col" "$id" "$titre" "$url" "$duree" "${debit:-0}" "$action"
    done
  done | sort -n -t$'\t' -k1,1 | cut -f2-
}

if [ "$mode" = "--liste" ]; then
  liste=$(inventaire)
  printf '%-9s %-11s %-34s %8s %7s %6s\n' "Action" "Collection" "Titre" "Taille" "Durée" "Mb/s"
  printf '%s\n' "$liste" | while IFS=$'\t' read -r col id titre url duree debit action; do
    [ -n "${id:-}" ] || continue
    o=$(curl -sI --max-time 15 "$url" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v+0}')
    printf '%-9s %-11s %-34s %7sMo %6ss %6s\n' "$action" "$col" "$titre" "$((o / 1048576))" "$duree" "$(awk -v d="$debit" 'BEGIN{printf "%.1f", d/1000000}')"
  done
  echo "ALLEGER : $(printf '%s\n' "$liste" | grep -c $'\tALLEGER$')   REMETTRE : $(printf '%s\n' "$liste" | grep -c $'\tREMETTRE$')"
  echo "LISTE_OK (rien n'a été modifié)"
  exit 0
fi

exec 9>"$ETAT/verrou"
flock -n 9 || { echo "DEJA_EN_COURS (voir --etat)"; exit 1; }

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

[ -w "$BASE" ] || { echo "BASE_INTROUVABLE $BASE"; exit 1; }
export RCLONE_CONFIG_OVH_TYPE=${RCLONE_TYPE_ESSAI:-s3} RCLONE_CONFIG_OVH_PROVIDER=Other RCLONE_CONFIG_OVH_ENDPOINT="$R2_ENDPOINT" \
  RCLONE_CONFIG_OVH_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" RCLONE_CONFIG_OVH_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
  RCLONE_CONFIG_OVH_REGION="${R2_REGION:-gra}" RCLONE_CONFIG_OVH_ACL="${R2_ACL:-public-read}"
sauvegarde="$SAUVEGARDES/data-avant-optimisation-videos.db"
if [ ! -s "$sauvegarde" ]; then
  log "Sauvegarde de la base -> $sauvegarde"
  sqlite3 "$BASE" ".backup '$sauvegarde'" || { echo "SAUVEGARDE_ECHEC"; exit 1; }
  chmod 600 "$sauvegarde"
fi

log "Inventaire…"
liste=$(inventaire)
if [ "$mode" = "--essai" ]; then
  un=$(printf '%s\n' "$liste" | awk -F'\t' '$7=="REMETTRE"' | head -1)
  [ -n "$un" ] || un=$(printf '%s\n' "$liste" | head -1)
  liste=$un
fi
echec() { printf '%s\t%s\t%s\t\techec\t%s\t%s\n' "$1" "$2" "$3" "$4" "$(maintenant)" >> "$JOURNAL"; log "ÉCHEC $1 $2 : $4"; }

faits=0; echecs=0
while IFS=$'\t' read -r col id titre url duree debit action; do
  [ -n "${id:-}" ] || continue
  actuel=$(sql "SELECT video_url FROM \"$col\" WHERE id=$(sqlq "$id")")
  [ "$actuel" = "$url" ] || { log "   sautée (adresse changée) : $titre"; continue; }
  src="$TRAVAIL/source"; out="$TRAVAIL/sortie.mp4"; rm -f "$src" "$out"
  octets=$(curl -sI --max-time 15 "$url" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v+0}')
  libre=$(df --output=avail -B1 "$TRAVAIL" | tail -1)
  if [ "$libre" -lt $(( octets * 22 / 10 + 1073741824 )) ]; then echec "$col" "$id" "$url" "pas assez de place sur le disque"; echecs=$((echecs + 1)); continue; fi
  log "→ $titre ($action, $((octets / 1048576)) Mo, $(awk -v d="$debit" 'BEGIN{printf "%.1f", d/1000000}') Mb/s)"
  if ! curl -fsSL --retry 3 --retry-delay 5 -o "$src" "$url"; then echec "$col" "$id" "$url" "téléchargement impossible"; echecs=$((echecs + 1)); continue; fi
  if [ "$action" = "ALLEGER" ]; then
    echelle="scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))'"
    nice -n 19 ffmpeg -hide_banner -loglevel error -nostdin -y -i "$src" -map 0:v:0 -map '0:a:0?' -vf "$echelle,format=yuv420p" \
      -c:v libx264 -preset veryfast -crf 23 -maxrate "$DEBIT_LECTURE" -bufsize $((DEBIT_LECTURE * 2)) -profile:v high -level:v 4.1 \
      -c:a aac -b:a 128k -ac 2 -movflags +faststart -max_muxing_queue_size 1024 "$out" \
      || { echec "$col" "$id" "$url" "conversion impossible"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue; }
  else
    nice -n 19 ffmpeg -hide_banner -loglevel error -nostdin -y -i "$src" -map 0 -c copy -movflags +faststart "$out" \
      || { echec "$col" "$id" "$url" "remise en ordre impossible"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue; }
  fi
  d_out=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" | cut -d. -f1)
  ecart=$(( ${d_out:-0} > duree ? ${d_out:-0} - duree : duree - ${d_out:-0} ))
  if [ -z "$d_out" ] || [ "$ecart" -gt 3 ]; then echec "$col" "$id" "$url" "sortie incomplète (${d_out:-?} s au lieu de $duree s)"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue; fi
  if [ "$(position_moov "$out")" != "debut" ]; then echec "$col" "$id" "$url" "index toujours à la fin"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue; fi

  cle="$PREFIXE_CLE/$(printf '%s' "$col" | tr 'A-Z' 'a-z')/$id-$(date +%Y%m%d%H%M%S).mp4"
  nouveau="$PUBLIC/$cle"
  if ! nice -n 19 rclone copyto "$out" "ovh:$R2_BUCKET/$cle" --s3-chunk-size 64M --retries 3 --low-level-retries 10 \
       --header-upload "Content-Type: video/mp4" -q </dev/null; then
    echec "$col" "$id" "$url" "envoi chez OVH impossible"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue
  fi
  t_pub=$(curl -sIL "$nouveau" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v}')
  code=$(curl -s -o /dev/null -w '%{http_code}' -r 0-0 "$nouveau")
  if [ "$t_pub" != "$(stat -c %s "$out")" ] || { [ "$code" != "206" ] && [ "$code" != "200" ]; }; then
    echec "$col" "$id" "$url" "vérification de la nouvelle adresse échouée (code $code)"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue
  fi
  nb_pt=$(sql "SELECT count(*) FROM PlaylistTrack WHERE video_url=$(sqlq "$url")")
  if ! sql "BEGIN; UPDATE \"$col\" SET video_url=$(sqlq "$nouveau"), updated=strftime('%Y-%m-%d %H:%M:%fZ','now') WHERE id=$(sqlq "$id") AND video_url=$(sqlq "$url");
            UPDATE PlaylistTrack SET video_url=$(sqlq "$nouveau"), updated=strftime('%Y-%m-%d %H:%M:%fZ','now') WHERE video_url=$(sqlq "$url"); COMMIT;"; then
    echec "$col" "$id" "$url" "mise à jour de la base impossible"; echecs=$((echecs + 1)); rm -f "$src" "$out"; continue
  fi
  avant=$((octets / 1048576)); apres=$(( $(stat -c %s "$out") / 1048576 ))
  printf '%s\t%s\t%s\t%s\tok\t%s %s Mo -> %s Mo, %s liens\t%s\n' "$col" "$id" "$url" "$nouveau" "$action" "$avant" "$apres" "$nb_pt" "$(maintenant)" >> "$JOURNAL"
  faits=$((faits + 1))
  log "   OK ($avant Mo -> $apres Mo, $nb_pt liens playlist)"
  rm -f "$src" "$out"
done <<< "$liste"
rm -f "$TRAVAIL/source" "$TRAVAIL/sortie.mp4"
log "OPTIMISATION_FIN : $faits vidéos optimisées, $echecs échecs (détail : $0 --etat)"
[ "$mode" = "--essai" ] && [ "$faits" = 1 ] && echo "ESSAI_OK : ouvrez cette vidéo dans l'appli pour vérifier qu'elle démarre vite."
exit 0
