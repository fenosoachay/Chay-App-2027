#!/usr/bin/env bash
# Diagnostic des vidéos du multimédia (LECTURE SEULE) : pourquoi le chargement est-il lent ?
# Pour chaque vidéo (Video, VideoEnfant ; les 40 plus récentes) : taille, durée, débit (Mb/s), définition, et
# position de l'index de lecture « moov » (au début = démarrage rapide ; à la fin = le téléphone doit d'abord aller
# chercher la fin du fichier). Puis un résumé. Usage : sudo bash /tmp/diagnostic-videos.sh  -> DIAGNOSTIC_VIDEOS_OK
set -u
BASE=/opt/pocketbase/pb_data/data.db
command -v sqlite3 >/dev/null || { echo "MANQUE_sqlite3"; exit 1; }
command -v ffprobe >/dev/null || { echo "MANQUE_ffprobe"; exit 1; }
q() { sqlite3 -readonly -separator '|' -cmd '.timeout 5000' "$BASE" "$1" 2>/dev/null; }
# moov au début ? On lit les en-têtes des boîtes MP4 de haut niveau (8 octets chacune), sans télécharger le fichier.
position_moov() {
  local url=$1 pos=0 i=0 h taille type
  while [ $i -lt 12 ]; do
    h=$(curl -s --max-time 15 -r "$pos-$((pos + 15))" "$url" | od -An -tx1 -N16 | tr -d ' \n')
    [ ${#h} -ge 16 ] || { echo "?"; return; }
    taille=$((16#${h:0:8})); type=${h:8:8} # 6d6f6f76 = moov, 6d646174 = mdat
    [ "$taille" -eq 1 ] && taille=$((16#${h:16:16}))
    case "$type" in 6d6f6f76) echo "debut"; return ;; 6d646174) echo "fin"; return ;; esac
    [ "$taille" -ge 8 ] || { echo "?"; return; }
    pos=$((pos + taille)); i=$((i + 1))
  done
  echo "?"
}
total=0; lents=0; fin=0; lourds=0
printf '%-11s %-28s %7s %7s %6s %9s %6s\n' "Collection" "Titre" "Taille" "Durée" "Mb/s" "Image" "Index"
for col in Video VideoEnfant; do
  ordre=$(q "SELECT name FROM pragma_table_info('$col') WHERE name IN ('created','created_date') LIMIT 1;")
  q "SELECT id, replace(substr(title,1,26),'|',' '), video_url FROM $col WHERE video_url LIKE 'http%' ORDER BY ${ordre:-rowid} DESC LIMIT 40;" | while IFS='|' read -r id titre url; do
    octets=$(curl -sI --max-time 15 "$url" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-length"{print $2}' | tail -1)
    info=$(timeout 30 ffprobe -v error -select_streams v:0 -show_entries stream=width,height:format=duration -of csv=p=0:s=x "$url" 2>/dev/null | tr '\n' ' ')
    dim=$(echo "$info" | awk '{print $1}'); duree=$(echo "$info" | awk '{print $2}' | cut -d. -f1)
    mbps="?"; [ -n "${octets:-}" ] && [ -n "${duree:-}" ] && [ "${duree:-0}" -gt 0 ] && mbps=$(awk -v o="$octets" -v d="$duree" 'BEGIN{printf "%.1f", o*8/d/1000000}')
    moov=$(position_moov "$url")
    mo=$(awk -v o="${octets:-0}" 'BEGIN{printf "%dMo", o/1048576}')
    printf '%-11s %-28s %7s %6ss %6s %9s %6s\n' "$col" "$titre" "$mo" "${duree:-?}" "$mbps" "${dim:-?}" "$moov"
  done
done
echo "=== Explication ==="
echo "  Index « fin » : démarrage lent (corrigeable sans perte : remise de l'index au début)."
echo "  Mb/s > 3 : vidéo lourde pour un téléphone en 4G/3G (corrigeable : version allégée pour la lecture)."
echo "=== Débit du serveur vers le stockage (10 s max, indicatif) ==="
u=$(q "SELECT video_url FROM Video WHERE video_url LIKE 'http%' LIMIT 1;")
[ -n "$u" ] && curl -s -o /dev/null --max-time 10 -r 0-20000000 -w '  %{speed_download} octets/s, premier octet en %{time_starttransfer} s\n' "$u"
echo "DIAGNOSTIC_VIDEOS_OK"
