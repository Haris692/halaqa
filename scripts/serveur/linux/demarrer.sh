#!/bin/bash
# Démarre / vérifie le serveur Halaqa (PC2, WSL) : Supabase, LiveKit, tunnels Cloudflare temporaires.
# Idempotent : lancé au démarrage puis toutes les 5 minutes par systemd (halaqa.timer).
H=/opt/halaqa; DK=$H/docker; LOG=$H/logs/demarrer.log; REPO=haris692/halaqa
log() { echo "$(date -Is)  $*" >> $LOG; }
compose() { docker compose -p halaqa -f $DK/docker-compose.yml -f $DK/docker-compose.halaqa.yml --project-directory $DK "$@"; }

# 1. fonctions du dépôt (si le clone Windows existe)
REPOFN=/mnt/c/Users/Haris/halaqa/supabase/functions
if [ -d $REPOFN ]; then for n in _shared livekit-token livekit-moderation; do
  rsync -a --delete --exclude .env $REPOFN/$n/ $DK/volumes/functions/$n/ 2>/dev/null || cp -r $REPOFN/$n $DK/volumes/functions/; done; fi

# 2. Supabase
compose up -d db auth rest realtime storage functions api-gw >/dev/null 2>&1

# 3. LiveKit (réseau de l'hôte : UDP 7882 par traversée de NAT)
if ! docker ps -q -f name=^livekit$ | grep -q .; then
  docker rm -f livekit >/dev/null 2>&1
  docker run -d --name livekit --network host --restart unless-stopped \
    -v $H/livekit/livekit.yaml:/etc/livekit.yaml:ro livekit/livekit-server:v1.13.11 --config /etc/livekit.yaml >/dev/null && log "LiveKit lancé."
fi

# 4. tunnels temporaires : relancés seulement s'ils sont arrêtés ou ne répondent plus
tunnel() { # nom port chemin_de_test
  local name=$1 port=$2 probe=$3 url
  url=$(docker logs $name 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1)
  if [ -n "$url" ] && docker ps -q -f name=^$name$ | grep -q . && \
     [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 $url$probe)" != "000" ] && \
     [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 $url$probe)" != "530" ]; then echo $url; return; fi
  docker rm -f $name >/dev/null 2>&1
  docker run -d --name $name --network host --restart unless-stopped cloudflare/cloudflared:2026.8.0 \
    tunnel --no-autoupdate --url http://127.0.0.1:$port >/dev/null
  for i in $(seq 60); do url=$(docker logs $name 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1); [ -n "$url" ] && break; sleep 1; done
  log "Tunnel $name : $url"; echo $url
}
URL=$(tunnel tunnel-api 8000 /auth/v1/health)
[ -z "$URL" ] && { log "Adresse du tunnel API introuvable."; exit 1; }
LK=$(tunnel tunnel-livekit 7890 /); LKWS=${LK/https:/wss:}
echo "$URL" > $H/url.txt; echo "$LKWS" > $H/livekit/url.txt

# 5. adresses publiques et clés LiveKit dans le .env
ENV=$DK/.env; before=$(md5sum < $ENV)
KEY=$(awk '/^keys:/{getline; gsub(/[ :]+/," "); print $1}' $H/livekit/livekit.yaml)
SEC=$(awk '/^keys:/{getline; sub(/^[^:]*:[ ]*/,""); print}' $H/livekit/livekit.yaml)
sed -i -E "s#^SUPABASE_PUBLIC_URL=.*#SUPABASE_PUBLIC_URL=$URL#; s#^API_EXTERNAL_URL=.*#API_EXTERNAL_URL=$URL/auth/v1#" $ENV
if [ -n "$LK" ]; then sed -i -E "s#^LIVEKIT_URL=.*#LIVEKIT_URL=http://host.docker.internal:7890#; s#^LIVEKIT_WS_URL=.*#LIVEKIT_WS_URL=$LKWS#; s#^LIVEKIT_API_KEY=.*#LIVEKIT_API_KEY=$KEY#; s#^LIVEKIT_API_SECRET=.*#LIVEKIT_API_SECRET=$SEC#" $ENV; fi
if [ "$before" != "$(md5sum < $ENV)" ]; then compose up -d auth functions api-gw >/dev/null 2>&1; log "Config Supabase mise à jour."; fi

# 6. site : variable du dépôt GitHub + redéploiement si l'adresse a changé
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  if [ "$(gh api repos/$REPO/actions/variables/VITE_SUPABASE_URL --jq .value 2>/dev/null)" != "$URL" ]; then
    gh variable set VITE_SUPABASE_URL --repo $REPO --body "$URL" && \
    gh variable set VITE_SUPABASE_PUBLISHABLE_KEY --repo $REPO --body "$(grep ^ANON_KEY= $ENV | cut -d= -f2-)" && \
    gh workflow run deploy.yml --repo $REPO --ref main && log "Variables GitHub mises à jour, déploiement relancé."
  fi
else
  [ "$(cat $H/.gh-warned 2>/dev/null)" = "$URL" ] || { log "gh non connecté : site non mis à jour pour $URL"; echo "$URL" > $H/.gh-warned; }
fi
