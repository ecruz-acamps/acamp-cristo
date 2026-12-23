#!/usr/bin/env bash
# Redefine a senha de um login:  ./redefinir-senha.sh email@exemplo.com
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
[ $# -eq 1 ] || { echo "Uso: ./redefinir-senha.sh email@exemplo.com"; exit 1; }
read -rsp 'Nova senha provisória (mínimo 10 caracteres): ' NOVA_SENHA; echo
export NOVA_SENHA
docker compose run --rm -e NOVA_SENHA migrar npm run redefinir-senha -- "$1"
