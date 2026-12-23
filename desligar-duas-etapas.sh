#!/usr/bin/env bash
# Para quem perdeu o celular e os códigos:  ./desligar-duas-etapas.sh email@exemplo.com
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
[ $# -eq 1 ] || { echo "Uso: ./desligar-duas-etapas.sh email@exemplo.com"; exit 1; }
docker compose run --rm migrar npm run desligar-duas-etapas -- "$1"
