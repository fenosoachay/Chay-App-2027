#!/usr/bin/env bash
# Inventaire des vidéos multimédia (décembre 2026) — LECTURE SEULE, rien n'est modifié.
# Pour chaque vidéo (collections Video et VideoEnfant) : où elle est (R2 / OVH / PocketBase), format, taille,
# et si elle doit être convertie (plus grand que 1080p, autre codec que H.264, 10 bits, HDR, niveau > 4.2).
# Usage (sur le serveur) : sudo bash /tmp/inventaire-videos.sh
# Résultat : tableau dans /tmp/inventaire-videos.tsv et résumé à l'écran (INVENTAIRE_OK).
set -u
BASE=/opt/pocketbase/pb_data/data.db
SORTIE=/tmp/inventaire-videos.tsv

for outil in sqlite3 ffprobe curl; do
  command -v "$outil" >/dev/null 2>&1 || { echo "MANQUE_$outil : sudo apt-get install -y ${outil/ffprobe/ffmpeg}"; exit 1; }
done
[ -r "$BASE" ] || { echo "BASE_INTROUVABLE $BASE"; exit 1; }

# Lecture seule : -readonly, aucune écriture possible dans la base.
requete() { sqlite3 -readonly -separator $'\t' "$BASE" "$1" 2>/dev/null; }

lieu() {
  case "$1" in
    *ovh.net*) echo OVH ;;
    *r2.dev*|*r2.cloudflarestorage.com*|*media.chay.fr*) echo R2 ;;
    *api.chay.fr*|/api/files/*) echo PocketBase ;;
    "") echo VIDE ;;
    *) echo AUTRE ;;
  esac
}

printf 'collection\tid\ttitre\tlieu\tcodec\tlargeur\thauteur\tpixels\tniveau\ttransfert\tduree_s\ttaille_o\taction\turl\n' > "$SORTIE"
n=0
for col in Video VideoEnfant; do
  requete "SELECT id, replace(replace(title, char(9), ' '), char(10), ' '), video_url FROM \"$col\" ORDER BY created" |
  while IFS=$'\t' read -r id titre url; do
    n=$((n + 1))
    l=$(lieu "$url")
    codec=""; w=""; h=""; pix=""; niv=""; trc=""; duree=""; taille=""
    if [ -n "$url" ]; then
      infos=$(timeout 60 ffprobe -v error -select_streams v:0 \
        -show_entries stream=codec_name,width,height,pix_fmt,level,color_transfer:format=duration \
        -of default=noprint_wrappers=1 "$url" 2>/dev/null)
      codec=$(sed -n 's/^codec_name=//p' <<<"$infos" | head -1)
      w=$(sed -n 's/^width=//p' <<<"$infos" | head -1)
      h=$(sed -n 's/^height=//p' <<<"$infos" | head -1)
      pix=$(sed -n 's/^pix_fmt=//p' <<<"$infos" | head -1)
      niv=$(sed -n 's/^level=//p' <<<"$infos" | head -1)
      trc=$(sed -n 's/^color_transfer=//p' <<<"$infos" | head -1)
      duree=$(sed -n 's/^duration=//p' <<<"$infos" | head -1 | cut -d. -f1)
      taille=$(timeout 30 curl -sIL "$url" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v}')
    fi
    petit=$(( ${w:-0} < ${h:-0} ? ${w:-0} : ${h:-0} ))
    if [ -z "$codec" ]; then action="ILLISIBLE"
    elif [ "$codec" != "h264" ] || [ "$petit" -gt 1080 ] || [ "${pix:-}" != "yuv420p" ] \
      || [ "${niv:-0}" -gt 42 ] || [ "$trc" = "smpte2084" ] || [ "$trc" = "arib-std-b67" ]; then action="CONVERTIR"
    else action="COPIER"
    fi
    printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$col" "$id" "$titre" "$l" "$codec" "$w" "$h" "$pix" "$niv" "$trc" "$duree" "$taille" "$action" "$url" >> "$SORTIE"
    printf '\r%s vidéos analysées…' "$n" >&2
  done
done
echo >&2

echo "=== Résumé ==="
awk -F'\t' 'NR>1 {
  nb[$4]++; o[$4]+=$12
  if ($4=="R2") { a[$13]++; d[$13]+=$11; ta[$13]+=$12 }
  tot++
} END {
  printf "Total : %d vidéos\n", tot
  for (k in nb) printf "  %-11s %4d vidéos  %7.1f Go\n", k, nb[k], o[k]/1e9
  print "Sur R2, à migrer :"
  for (k in a) printf "  %-10s %4d vidéos  %7.1f Go  %6.1f h de vidéo\n", k, a[k], ta[k]/1e9, d[k]/3600
}' "$SORTIE"
echo "--- Vidéos à convertir (toutes sources) ---"
awk -F'\t' 'NR>1 && $13!="COPIER" {printf "  %s | %s | %s %sx%s %s niveau %s | %s\n", $4, $3, $5, $6, $7, $8, $9, $13}' "$SORTIE" | head -40
echo "--- Serveur ---"
echo "  coeurs : $(nproc)   disque libre : $(df -h /opt | awk 'NR==2{print $4}')"
echo "  LiveKit sur ce serveur : $(systemctl is-active livekit 2>/dev/null || echo non)"
echo "INVENTAIRE_OK ($SORTIE)"
