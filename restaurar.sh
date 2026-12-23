#!/usr/bin/env bash
# Substitui o banco atual pelo de um backup:  ./restaurar.sh backups/arquivo.dump
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
arquivo="${1:-}"
[ -r "$arquivo" ] || { echo "Uso: ./restaurar.sh backups/arquivo.dump (com sudo se o arquivo for do root)"; exit 1; }
read -rp "Isto APAGA os dados atuais e restaura $arquivo. Digite RESTAURAR para continuar: " r
[ "$r" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }
docker compose stop app backup
docker compose up -d --wait db
(umask 077; mkdir -p backups; docker compose exec -T db pg_dump -U postgres -Fc acamp > "backups/antes-de-restaurar-$(date +%Y%m%d-%H%M%S).dump")
# restaura numa base nova e só troca se der certo
docker compose exec -T db dropdb -U postgres --if-exists acamp_novo
docker compose exec -T db createdb -U postgres acamp_novo
docker compose exec -T db pg_restore -U postgres -d acamp_novo --exit-on-error < "$arquivo"
docker compose exec -T db dropdb -U postgres --force acamp
docker compose exec -T db psql -U postgres -d postgres -qc 'alter database acamp_novo rename to acamp'
docker compose up -d
echo "Restaurado."
