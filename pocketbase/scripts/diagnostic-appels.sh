#!/usr/bin/env bash
# Diagnostic des appels (LiveKit) — LECTURE SEULE, rien n'est modifié. Décembre 2026.
# Montre : service LiveKit, ports d'appel ouverts, pare-feu, charge du serveur, et par quel chemin les téléphones
# se sont connectés ces 7 derniers jours (UDP = bon ; TCP ou TURN = chemin de secours, plus lent et plus haché).
# Usage (sur le serveur) : sudo bash /tmp/diagnostic-appels.sh   -> DIAGNOSTIC_OK
set -u
echo "=== LiveKit ==="
echo "  service : $(systemctl is-active livekit 2>/dev/null)   version : $(/usr/local/bin/livekit-server --version 2>/dev/null | tail -1)"
echo "  redémarrages (7 j) : $(journalctl -u livekit --since '7 days ago' --no-pager 2>/dev/null | grep -c 'Started livekit')"

echo "=== Ports d'appel en écoute ==="
ss -ltn 2>/dev/null | grep -q ':7881 ' && echo "  7881/tcp : OK" || echo "  7881/tcp : FERMÉ"
ss -lun 2>/dev/null | grep -q ':3478 ' && echo "  3478/udp (TURN) : OK" || echo "  3478/udp (TURN) : FERMÉ"
n=$(ss -lun 2>/dev/null | awk '{print $4}' | grep -oE ':[0-9]+$' | tr -d : | awk '$1>=50000 && $1<=60000' | wc -l)
echo "  50000-60000/udp en écoute : $n port(s)"

echo "=== Pare-feu du serveur ==="
if command -v ufw >/dev/null; then ufw status 2>/dev/null | sed 's/^/  /' | head -20; else echo "  ufw absent"; fi

echo "=== Charge du serveur ==="
echo "  coeurs : $(nproc)   charge (1, 5, 15 min) : $(cut -d' ' -f1-3 /proc/loadavg)"
free -h | awk 'NR<=2 {print "  " $0}'
echo "  processus qui utilisent le plus le processeur :"
ps -eo pcpu,ni,comm --sort=-pcpu | head -6 | sed 's/^/    /'

echo "=== Chemin des connexions (7 derniers jours) ==="
J=$(journalctl -u livekit --since '7 days ago' --no-pager -o cat 2>/dev/null)
for t in udp tcp turn; do
  printf '  %-5s %s\n' "$t" "$(printf '%s\n' "$J" | grep -ioE "\"?connectionType\"?[\": =]+\"?$t" | wc -l)"
done
echo "  échecs de connexion média (ICE) : $(printf '%s\n' "$J" | grep -ciE 'ice.*(fail|timeout)|failed to connect|peer connection failed')"
echo "  coupures (déconnexions) : $(printf '%s\n' "$J" | grep -ciE 'participant (closing|disconnected)|connection closed')"
echo "  dernières erreurs :"
printf '%s\n' "$J" | grep -iE '"level":"(error|warn)"|\bERROR\b|\bWARN\b' | tail -5 | cut -c1-200 | sed 's/^/    /'

echo "=== Réseau ==="
echo "  IP publique vue par LiveKit : $(printf '%s\n' "$J" | grep -oE 'nodeIP[\": ]+[0-9.]+' | tail -1)"
echo "DIAGNOSTIC_OK"
