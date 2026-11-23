set -e
apt-get install -y -qq rsync gh >/dev/null 2>&1 || apt-get install -y -qq rsync >/dev/null
tr -d '\r' < /mnt/c/Users/Haris/halaqa-transfert/demarrer.sh > /opt/halaqa/demarrer.sh; chmod 700 /opt/halaqa/demarrer.sh
cat > /etc/systemd/system/halaqa.service <<'U'
[Unit]
Description=Serveur Halaqa (Supabase, LiveKit, tunnels)
After=docker.service network-online.target
Requires=docker.service
[Service]
Type=oneshot
ExecStart=/opt/halaqa/demarrer.sh
TimeoutStartSec=600
U
cat > /etc/systemd/system/halaqa.timer <<'U'
[Unit]
Description=Vérifie le serveur Halaqa toutes les 5 minutes
[Timer]
OnBootSec=30s
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
U
systemctl daemon-reload; systemctl enable --now halaqa.timer >/dev/null 2>&1
docker pull -q livekit/livekit-server:v1.13.11 >/dev/null; docker pull -q cloudflare/cloudflared:2026.8.0 >/dev/null
systemctl start halaqa.service; echo "service: $?"
tail -8 /opt/halaqa/logs/demarrer.log
docker ps --format '{{.Names}}\t{{.Status}}' | sort
gh --version | head -1
