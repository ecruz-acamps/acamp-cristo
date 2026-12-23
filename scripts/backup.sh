#!/bin/bash
# Roda no container "backup": um dump por dia, guardando os últimos 14 dias.
set -u
umask 077
while true; do
  arquivo="/backups/auto-$(date +%F).dump"
  if [ ! -s "$arquivo" ]; then
    if pg_dump -h db -U postgres -Fc acamp > "$arquivo.parcial"; then
      mv "$arquivo.parcial" "$arquivo"; echo "backup: $arquivo"
      find /backups -name 'auto-*.dump' -mtime +14 -delete
    else
      rm -f "$arquivo.parcial"; echo "backup FALHOU" >&2
    fi
  fi
  sleep 3600
done
