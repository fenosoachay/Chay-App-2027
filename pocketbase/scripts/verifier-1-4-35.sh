#!/usr/bin/env bash
# Vérification 1.4.35 (LECTURE SEULE) : les ajouts faits au démarrage par migration_1_4_35.pb.js sont-ils en place ?
#  - « Spécialement pour » : champ pour_qui ET règles de lecture, sur les contenus et leurs copies ;
#  - Comment.reactions ; « versets » dans Playlist.category ; erreurs de migration dans le journal de PocketBase.
# Usage : sudo bash /tmp/verifier-1-4-35.sh   -> VERIF_1_4_35_OK (ou la liste de ce qui manque)
set -u
BASE=/opt/pocketbase/pb_data/data.db
AUX=/opt/pocketbase/pb_data/auxiliary.db
command -v sqlite3 >/dev/null || { echo "MANQUE_sqlite3"; exit 1; }
q() { sqlite3 -readonly -cmd '.timeout 5000' "$1" "$2" 2>/dev/null; }
manque=0
for c in MusicTrack Sermon Video VideoEnfant Article YouTubeVideo GalleryImage Livre Announcement PlaylistTrack Content; do
  existe=$(q "$BASE" "SELECT count(*) FROM _collections WHERE name='$c';")
  [ "$existe" = "1" ] || { echo "  . $c : collection absente (ignorée)"; continue; }
  champ=$(q "$BASE" "SELECT instr(fields, '\"name\":\"pour_qui\"') > 0 FROM _collections WHERE name='$c';")
  regle=$(q "$BASE" "SELECT (listRule IS NULL OR instr(listRule,'pour_qui') > 0) AND (viewRule IS NULL OR instr(viewRule,'pour_qui') > 0) FROM _collections WHERE name='$c';")
  if [ "$champ" = "1" ] && [ "$regle" = "1" ]; then echo "  = $c : spécialement pour OK"; else echo "  ! $c : champ=$champ règles=$regle"; manque=1; fi
done
r=$(q "$BASE" "SELECT instr(fields, '\"name\":\"reactions\"') > 0 FROM _collections WHERE name='Comment';")
[ "$r" = "1" ] && echo "  = Comment.reactions OK" || { echo "  ! Comment.reactions absent"; manque=1; }
v=$(q "$BASE" "SELECT instr(fields, '\"versets\"') > 0 FROM _collections WHERE name='Playlist';")
[ "$v" = "1" ] && echo "  = Playlist : catégorie versets OK" || { echo "  ! Playlist : versets absent"; manque=1; }
echo "=== Journal (migration 1.4.35, dernières lignes) ==="
q "$AUX" "SELECT substr(created,1,19) || '  ' || message || '  ' || substr(data,1,160) FROM _logs WHERE message LIKE '%1.4.35%' OR message LIKE '%pourQui%' OR message LIKE '%presence%' ORDER BY created DESC LIMIT 12;"
err=$(q "$AUX" "SELECT count(*) FROM _logs WHERE level >= 8 AND (message LIKE '%1.4.35%' OR message LIKE '%pourQui%' OR message LIKE '%presence%' OR message LIKE '%mentions%');")
[ "${err:-0}" = "0" ] || { echo "  ! $err erreur(s) dans le journal"; manque=1; }
[ "$manque" = "0" ] && echo "VERIF_1_4_35_OK" || echo "VERIF_1_4_35_INCOMPLETE"
