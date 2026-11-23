#!/bin/bash
set -e
SRC=/mnt/c/Users/Haris/halaqa-transfert
H=/opt/halaqa
mkdir -p $H/livekit $H/logs $H/sauvegardes
if [ ! -f $H/docker/.env ]; then tar xzf $SRC/docker.tgz -C $H; fi
cp $SRC/livekit.yaml $H/livekit/livekit.yaml
# LiveKit sous Linux : interface réseau eth1 (mode mirrored), signalisation aussi joignable par les conteneurs
sed -i 's/^      - Ethernet$/      - eth1/' $H/livekit/livekit.yaml
sed -i 's/^  - 127.0.0.1$/  - 127.0.0.1\n  - 172.17.0.1/' $H/livekit/livekit.yaml
# annoncer aussi l'adresse du réseau local : sans autorisation micro/caméra, Chrome masque les
# adresses locales du navigateur, et un appareil de la maison ne joindrait le serveur que par la box
grep -q advertise_internal_ip $H/livekit/livekit.yaml || sed -i 's/^  use_external_ip: true$/&\n  advertise_internal_ip: true/' $H/livekit/livekit.yaml
chmod 600 $H/docker/.env $H/livekit/livekit.yaml
# Docker Engine Linux : host.docker.internal n'existe pas par défaut
cd $H/docker
if ! grep -q host-gateway docker-compose.halaqa.yml; then
  sed -i 's/^  functions:$/  functions:\n    extra_hosts:\n      - host.docker.internal:host-gateway/' docker-compose.halaqa.yml
fi
# volumes de données : restauration à l'identique (base arrêtée)
for v in halaqa-db-data db-config; do
  name=halaqa_$v
  if ! docker volume inspect $name >/dev/null 2>&1; then
    docker volume create --label com.docker.compose.project=halaqa --label com.docker.compose.volume=$v $name >/dev/null
    docker run --rm -v $name:/v -v $SRC:/in:ro busybox sh -c "tar xzf /in/$name.tgz -C /v --numeric-owner 2>/dev/null || tar xzf /in/$name.tgz -C /v"
    echo "volume $name restauré"
  fi
done
docker compose -p halaqa -f docker-compose.yml -f docker-compose.halaqa.yml pull -q db auth rest realtime functions api-gw
docker compose -p halaqa -f docker-compose.yml -f docker-compose.halaqa.yml up -d db auth rest realtime functions api-gw 2>&1 | tail -3
sleep 20
docker compose -p halaqa ps --format '{{.Service}}\t{{.Status}}'
