#!/usr/bin/env bash
# Roda no SERVIDOR (serviço acamp-atualizar, instalado pelo ./instalar.sh), nunca dentro da aplicação.
# A aplicação só cria um arquivo vazio em atualizacao/pedido/; o resultado sai em atualizacao/status/,
# que ela lê mas não escreve.
# Tudo entre chaves: o bash lê o bloco inteiro antes do "git pull" poder trocar este arquivo.
{
set -uo pipefail
umask 022
cd "$(dirname "$(readlink -f "$0")")/.." || exit 1
P=atualizacao/pedido
S=atualizacao/status
git_() { git -c safe.directory="$PWD" "$@"; }

if [ -e "$P/atualizar" ] || [ -L "$P/atualizar" ]; then
  rm -rf "$P/atualizar"
  echo rodando > "$S/estado"
  if { echo "== $(date '+%d/%m/%Y %H:%M') ==" && git_ pull --ff-only && ./instalar.sh; } > "$S/log.txt" 2>&1 < /dev/null
  then echo concluido > "$S/estado"
  else echo falhou > "$S/estado"; fi
fi

# há versão nova? (também roda sozinho a cada 30 minutos)
rm -rf "$P/verificar"
if git_ fetch -q; then
  git_ log --no-merges -n 20 --format=%s "$(cat "$S/versao" 2>/dev/null || git_ rev-parse HEAD)..@{u}" > "$S/novidades.txt"
  rm -f "$S/erro"
else
  echo "Não foi possível consultar o GitHub." > "$S/erro"
fi
exit 0
}
