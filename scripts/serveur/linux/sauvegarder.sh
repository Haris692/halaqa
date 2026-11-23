#!/bin/bash
# Sauvegarde nocturne de Halaqa : base (auth, public, storage ; données seules) et fichiers audio
# des devoirs. 30 dernières gardées, copiées aussi sur le disque Windows D: (hors de WSL).
DIR=/opt/halaqa/sauvegardes; WIN=/mnt/d/halaqa-sauvegardes; mkdir -p $DIR $WIN
STAMP=$(date +%F_%H%M); F=halaqa-$STAMP.sql; A=audio-$STAMP.tgz
docker exec supabase-db pg_dump -U supabase_admin -d postgres --data-only --disable-triggers --schema=auth --schema=public --schema=storage \
  --exclude-table=auth.schema_migrations --exclude-table=auth.audit_log_entries --exclude-table=storage.migrations > $DIR/$F
if [ $(stat -c %s $DIR/$F) -lt 1000 ]; then echo "$(date -Is) échec sauvegarde" >> $DIR/erreurs.log; rm -f $DIR/$F; exit 1; fi
tar czf $DIR/$A -C /opt/halaqa/docker/volumes storage 2>/dev/null
cp $DIR/$F $DIR/$A $WIN/ 2>/dev/null
cp /opt/halaqa/docker/.env $WIN/serveur.env.copie 2>/dev/null
for d in $DIR $WIN; do
  ls -1t $d/halaqa-*.sql 2>/dev/null | tail -n +31 | xargs -r rm
  ls -1t $d/audio-*.tgz 2>/dev/null | tail -n +31 | xargs -r rm
done
