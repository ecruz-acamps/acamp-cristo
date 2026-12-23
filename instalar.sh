#!/usr/bin/env bash
# Instala ou atualiza o Acamp Cristo com Docker. Pode rodar quantas vezes precisar.
#   ./instalar.sh            instala; se já estiver instalado, faz backup e atualiza
#   git pull && ./instalar.sh   atualiza para a versão mais nova
#   ./instalar.sh --rede        libera o acesso pela rede local, por HTTP (fica gravado no .env)
#   ./instalar.sh --local       volta a aceitar só a própria máquina
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

info() { printf '\n==> %s\n' "$*"; }
erro() { printf '\nERRO: %s\n' "$*" >&2; exit 1; }
perguntar() { local r; read -rp "$1" r || erro "Sem resposta."; printf '%s' "$r"; }
senha_aleatoria() { od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }

modo="${1:-}"
case "$modo" in ""|--rede|--local) ;; *) erro "Opção desconhecida: $modo (use --rede ou --local)";; esac

# ---------- Docker ----------
SUDO=""; [ "$(id -u)" -eq 0 ] || SUDO="sudo"
if ! command -v docker >/dev/null; then
  [ -t 0 ] || erro "Docker não encontrado. Instale: https://docs.docker.com/engine/install/"
  [ "$(perguntar 'Docker não encontrado. Instalar agora pelo script oficial (get.docker.com)? [s/N] ')" = "s" ] || erro "Instale o Docker e rode de novo."
  command -v curl >/dev/null || erro "Instale o curl (ex.: sudo apt install curl) e rode de novo."
  tmp=$(mktemp); curl -fsSL https://get.docker.com -o "$tmp"; $SUDO sh "$tmp"; rm -f "$tmp"
fi
if docker info >/dev/null 2>&1; then DOCKER=(docker)
elif $SUDO docker info >/dev/null 2>&1; then DOCKER=(sudo docker)
else erro "O Docker está instalado, mas não está respondendo. Tente: sudo systemctl start docker"; fi
"${DOCKER[@]}" compose version >/dev/null 2>&1 || erro "Falta o Docker Compose v2 (pacote docker-compose-plugin)."
dc() { "${DOCKER[@]}" compose "$@"; }

# ---------- Senhas (.env) ----------
projeto=$(POSTGRES_PASSWORD=x APP_DB_PASSWORD=x dc config | sed -n 's/^name: //p' | head -1)
volume=$("${DOCKER[@]}" volume ls -q --filter "label=com.docker.compose.project=$projeto" --filter "label=com.docker.compose.volume=dados")
if [ ! -f .env ]; then
  [ -z "$volume" ] || erro "Já existe um banco ($volume), mas o arquivo .env sumiu. Restaure o .env: senhas novas não abrem o banco antigo."
  info "Gerando senhas em .env"
  (umask 077; printf 'POSTGRES_PASSWORD=%s\nAPP_DB_PASSWORD=%s\nCOOKIE_INSEGURO=0\n' "$(senha_aleatoria)" "$(senha_aleatoria)" > .env)
fi
for v in POSTGRES_PASSWORD APP_DB_PASSWORD; do
  grep -Eq "^$v=.+" .env || erro "Preencha $v no arquivo .env."
done

(umask 077; mkdir -p backups)

# ---------- Acesso pela rede ----------
definir() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '\n%s=%s\n' "$1" "$2" >> .env; fi; }
# sem HTTPS o navegador só guarda o login se o cookie não for "secure"
if [ "$modo" = "--rede" ]; then definir APP_BIND 0.0.0.0; definir COOKIE_INSEGURO 1; fi
if [ "$modo" = "--local" ]; then definir APP_BIND 127.0.0.1; definir COOKIE_INSEGURO 0; fi

# ---------- Backup antes de atualizar ----------
if [ -n "$volume" ]; then
  info "Fazendo backup do banco antes de atualizar"
  dc up -d --wait db
  arquivo="backups/acamp-$(date +%Y%m%d-%H%M%S).dump"
  (umask 077; dc exec -T db pg_dump -U postgres -Fc acamp > "$arquivo.parcial") || erro "O backup falhou. Nada foi atualizado."
  mv "$arquivo.parcial" "$arquivo"
  echo "Backup em $arquivo"
fi

# ---------- Subir ----------
info "Construindo e subindo (a primeira vez demora alguns minutos)"
dc up -d --build
info "Aguardando a aplicação responder"
for i in $(seq 1 60); do
  curl -fsS -o /dev/null http://127.0.0.1:4005/login 2>/dev/null && break
  [ "$i" -lt 60 ] || { dc logs --tail 40 migrar app; erro "A aplicação não respondeu na porta 4005."; }
  sleep 2
done

# ---------- Primeiro acampamento ----------
total=$(dc exec -T db psql -U postgres -d acamp -Atc 'select count(*) from app.acampamento')
if [ "$total" = "0" ]; then
  if [ -t 0 ]; then
    info "Criar o primeiro acampamento"
    while :; do
      slug=$(perguntar 'Endereço curto (letras minúsculas, números e hífen; ex.: sao-padre-pio): ')
      [[ "$slug" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ && ! "$slug" =~ ^(login|sair|api)$ ]] && break
      echo "Endereço inválido."
    done
    nome=$(perguntar 'Nome do acampamento: ')
    email=$(perguntar 'E-mail do administrador: ')
    admin=$(perguntar 'Nome do administrador: ')
    while :; do
      read -rsp 'Senha do administrador (mínimo 10 caracteres): ' s1; echo
      read -rsp 'Repita a senha: ' s2; echo
      [ "${#s1}" -ge 10 ] && [ "$s1" = "$s2" ] && break
      echo "Senhas diferentes ou curtas."
    done
    # a senha vai por variável de ambiente, para não aparecer na lista de processos nem no histórico
    export ADMIN_SENHA="$s1"
    if [ "${DOCKER[0]}" = "docker" ]; then
      dc run --rm -e ADMIN_SENHA migrar npm run criar-acampamento -- "$slug" "$nome" "$email" "$admin"
    else
      $SUDO --preserve-env=ADMIN_SENHA docker compose run --rm -e ADMIN_SENHA migrar npm run criar-acampamento -- "$slug" "$nome" "$email" "$admin"
    fi
    unset ADMIN_SENHA s1 s2
  else
    echo "Nenhum acampamento ainda. Rode ./instalar.sh num terminal para criar o primeiro."
  fi
fi

info "Pronto: http://127.0.0.1:4005"
if grep -q '^APP_BIND=0\.0\.0\.0' .env; then
  ip=$(hostname -I 2>/dev/null | awk '{print $1}') || ip=""
  echo "Na rede: http://${ip:-IP-DO-SERVIDOR}:4005 (sem criptografia: use só em rede confiável)."
else
  echo "Para acessar pela rede local: ./instalar.sh --rede"
fi
echo "Na internet, publique pelo túnel Cloudflare apontando para http://localhost:4005."
echo "Guarde o arquivo .env em lugar seguro: sem ele o banco não abre."
