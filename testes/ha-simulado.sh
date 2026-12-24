#!/usr/bin/env bash
# Ensaio da alta disponibilidade numa máquina só (como root, com PostgreSQL 16 e etcd instalados; sem Docker):
# dois PostgreSQL em 127.0.0.1 e 127.0.0.2 fazem os dois servidores, 127.0.0.3 é a testemunha, e um "sftp" de mentira
# copia os arquivos entre as pastas. Testa configuração, réplica, troca planejada, queda, troca automática e volta.
set -u
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
T=$(mktemp -d /tmp/acamp-ha.XXXXXX); chmod 755 "$T"
HA="$RAIZ/scripts/ha/acamp-ha"
PGBIN=/usr/lib/postgresql/16/bin
FALHAS=0
confere() { if eval "$2" >/dev/null 2>&1; then echo "  ✓ $1"; else echo "  ✗ $1"; FALHAS=$((FALHAS+1)); fi; }
esperar() { local i; for i in $(seq 1 "$2"); do eval "$1" >/dev/null 2>&1 && return 0; sleep 1; done; return 1; }

cat > "$T/sftp" <<'FAKE'
#!/usr/bin/env bash
# entende o mínimo que o acamp-ha usa; a "rede" cai se o arquivo de corte existir
[ -e "$SIM_CORTE" ] && exit 255
r="$HA_SIM_OUTRO_CHROOT"
while read -r cmd a b; do
  ign=""; [[ $cmd == -* ]] && { ign=1; cmd=${cmd#-}; }
  case $cmd in
    get) cp "$r$a" "$b" 2>/dev/null ;; put) cp "$a" "$r$b" 2>/dev/null ;;
    rename) mv "$r$a" "$r$b" 2>/dev/null ;; rm) rm "$r$a" 2>/dev/null ;;
  esac || [ -n "$ign" ] || exit 1
done
FAKE
chmod +x "$T/sftp"
cat > "$T/app.js" <<'JS'
require("http").createServer((q, r) => r.end("ok")).listen(4005, process.argv[2]);
JS

for n in 1 2; do
  outro=$((3-n))
  d="$T/s$n"; mkdir -p "$d/app/atualizacao/status" "$d/app/atualizacao/pedido" "$d/chroot/acamp" "$d/etc"
  printf 'ADMIN_PLATAFORMA=dono@teste.local\n' > "$d/app/.env"
  echo "1111111111111111111111111111111111111111" > "$d/app/atualizacao/status/versao"
  cat > "$d/env" <<ENV
export HA_SIMULAR=1 HA_ETC=$d/etc HA_CHROOT=$d/chroot HA_APP=$d/app HA_LOG=$d/ha.log SFTP=$T/sftp
export HA_SIM_OUTRO_CHROOT=$T/s$outro/chroot SIM_CORTE=$T/corte$n HA_SIM_IP=127.0.0.$n HA_SIM_PGDATA=$d/pg
export HA_SIM_APP=$T/app.js HA_APP_URL=http://127.0.0.$n:4005/ HA_ETCD_ETC=$d/etcd HA_ETCD_DADOS=$d/etcd-dados HA_BOOT_ESPERA_SEG=10
ENV
  install -d -o postgres "$d/pg"
  runuser -u postgres -- $PGBIN/initdb -D "$d/pg" -A trust -U postgres >/dev/null
  mkdir -p "/tmp/ha-sock-127.0.0.$n"; chmod 777 "/tmp/ha-sock-127.0.0.$n"
  touch "$d/pg.log"; chown postgres "$d/pg.log"
done
chmod 755 "$T"/s1 "$T"/s2
em() { local n=$1; shift; ( . "$T/s$n/env"; "$@" ); }
ha() { local n=$1; shift; em "$n" "$HA" "$@"; }
q() { psql -h "/tmp/ha-sock-127.0.0.$1" -p 5433 -U postgres -d acamp -Atc "$2" 2>/dev/null; }
limpar() {
  for n in 1 2; do
    for p in "$T"/s$n/etc/sim/*.pid; do [ -e "$p" ] && kill "$(cat "$p")" 2>/dev/null; done
    runuser -u postgres -- $PGBIN/pg_ctl -D "$T/s$n/pg" -m immediate stop >/dev/null 2>&1
  done
  [ -n "${PID_T:-}" ] && kill "$PID_T" 2>/dev/null
  [ -n "${MANTER:-}" ] && echo "pasta mantida: $T" || rm -rf "$T"
}
trap limpar EXIT

# o "ativo" nasce com um banco; o outro está vazio
runuser -u postgres -- $PGBIN/pg_ctl -D "$T/s1/pg" -w -l "$T/s1/pg.log" -o "-c listen_addresses=127.0.0.1 -p 5433 -k /tmp/ha-sock-127.0.0.1" start >/dev/null
psql -h /tmp/ha-sock-127.0.0.1 -p 5433 -U postgres -qc 'create database acamp'
q 1 'create table t (v text); insert into t values ($$antes$$)'

echo "== configurar =="
K1=$(ha 1 chave); K2=$(ha 2 chave)
ha 1 configurar --papel ativo --outro-ip 127.0.0.2 --este-nome "Servidor 1" --outro-nome "Servidor 2" --chave-outro "$K2" >/dev/null
ha 2 configurar --papel reserva --outro-ip 127.0.0.1 --este-nome "Servidor 2" --outro-nome "Servidor 1" --chave-outro "$K1" >/dev/null
confere "nome com aspas é recusado" '! ha 1 configurar --papel ativo --outro-ip 127.0.0.2 --este-nome "a\"b" --outro-nome x'
confere "virar reserva num ativo é recusado" '! ha 1 configurar --papel reserva --outro-ip 127.0.0.2 --este-nome a --outro-nome b'
ha 1 tick; ha 2 tick; ha 1 tick
confere "reserva copiou o banco" '[ "$(q 2 "select v from t")" = antes ]'
confere "reserva está em modo réplica" '[ "$(q 2 "select pg_is_in_recovery()")" = t ]'
q 1 'insert into t values ($$depois$$)'
confere "o que o ativo grava chega na reserva" 'esperar "[ \"\$(q 2 \"select count(*) from t\")\" = 2 ]" 10'
confere ".env do ativo chegou na reserva" 'grep -q "^HA_REPL_SENHA=" "$T/s2/app/.env"'
confere "tela do ativo: réplica em dia" 'grep -q "\"replicaOk\":true" "$T/s1/app/atualizacao/status/ha.json" && python3 -m json.tool "$T/s1/app/atualizacao/status/ha.json"'

echo "== troca planejada =="
ha 2 tick
ha 1 alternar >/dev/null
( ha 2 tick ) & B=$!
for i in $(seq 1 40); do ha 1 tick; [ "$(cat "$T/s1/etc/papel")" = reserva ] && break; sleep 2; done
wait $B
confere "servidor 2 virou ativo" '[ "$(cat "$T/s2/etc/papel")" = ativo ] && [ "$(q 2 "select pg_is_in_recovery()")" = f ]'
confere "nenhum dado perdido" '[ "$(q 2 "select count(*) from t")" = 2 ]'
ha 2 tick; ha 1 tick; ha 2 tick
confere "servidor 1 voltou como reserva, copiando do 2" '[ "$(q 1 "select pg_is_in_recovery()")" = t ]'
confere "o banco antigo do servidor 1 foi guardado" 'ls "$T"/s1/app/backups/antes-de-virar-reserva-*.dump'

echo "== testemunha =="
saida=$(ha 2 testemunha preparar --ip-este 127.0.0.2 --ip-testemunha 127.0.0.3)
ha 1 testemunha entrar >/dev/null
mkdir -p "$T/t/p"; printf '%s\n' "$saida" | sed -n '/^-----INICIO/,/^-----FIM/p' | grep -v -- ----- | base64 -d | tar xz -C "$T/t/p"
sed -e "s#/etc/acamp-etcd/#$T/t/p/#g" -e "s#^data-dir: .*#data-dir: $T/t/dados#" "$T/t/p/etcd.yml" > "$T/t/etcd.yml"
etcd --config-file "$T/t/etcd.yml" > "$T/t/etcd.log" 2>&1 & PID_T=$!
confere "3 de 3 votos e réplica armada nos dois" 'esperar "[ -e $T/s2/etc/estado/testemunha-armada ] && [ -e $T/s1/etc/estado/testemunha-armada ]" 60'
ha 2 tick; ha 1 tick
confere "tela mostra 3 votos" 'grep -q "\"votosNoAr\":3" "$T/s2/app/atualizacao/status/ha.json"'

echo "== queda do ativo (servidor 2) =="
q 2 'insert into t values ($$antes da queda$$)'; sleep 6; ha 1 tick
touch "$T/corte1"
for p in "$T"/s2/etc/sim/*.pid; do kill -9 "$(cat "$p")" 2>/dev/null; done
runuser -u postgres -- $PGBIN/pg_ctl -D "$T/s2/pg" -m immediate stop >/dev/null
ini=$(date +%s)
confere "servidor 1 assumiu sozinho" 'esperar "[ \"\$(cat $T/s1/etc/papel)\" = ativo ] && [ \"\$(q 1 \"select pg_is_in_recovery()\")\" = f ]" 150'
echo "  (assumiu em $(( $(date +%s) - ini )) s)"
confere "dados até a queda preservados" '[ "$(q 1 "select count(*) from t")" = 3 ]'

echo "== o que caiu volta =="
rm "$T/corte1"
ha 2 boot
confere "volta como reserva, nunca como segundo ativo" '[ "$(cat "$T/s2/etc/papel")" = reserva ]'
q 1 'insert into t values ($$no novo ativo$$)'
ha 1 tick; ha 2 tick; ha 1 tick
confere "recebe o banco do novo ativo" 'esperar "[ \"\$(q 2 \"select count(*) from t\")\" = 4 ]" 20'
confere "um só ativo" '[ "$(cat "$T/s1/etc/papel")/$(cat "$T/s2/etc/papel")" = ativo/reserva ]'

echo "== ativo isolado =="
ha 2 tick
# o ativo perde os outros dois votos: para o etcd da testemunha e o do outro servidor
kill "$PID_T"; PID_T=""; em 2 bash -c 'kill "$(cat "$HA_ETC/sim/guarda.pid")" "$(cat "$HA_ETC/sim/etcd.pid")"'
touch "$T/corte1"
confere "isolado, ele se rebaixa sozinho" 'esperar "[ \"\$(cat $T/s1/etc/papel)\" = reserva ]" 60'
confere "e para o sistema" '! curl -fsS -m 3 http://127.0.0.1:4005/'

echo "== a rede volta e ninguém tinha assumido =="
# a reserva continua fora (sem o guarda dela): só o antigo ativo e a testemunha se veem
rm "$T/corte1"
etcd --config-file "$T/t/etcd.yml" >> "$T/t/etcd.log" 2>&1 & PID_T=$!
confere "o último ativo retoma sozinho" 'esperar "[ \"\$(cat $T/s1/etc/papel)\" = ativo ] && curl -fsS -m 3 http://127.0.0.1:4005/" 120'
confere "sem perder dados" '[ "$(q 1 "select count(*) from t")" = 4 ]'
ha 2 tick; ha 1 tick; ha 2 tick
confere "a reserva volta a receber o banco" '[ "$(cat "$T/s2/etc/papel")" = reserva ] && esperar "[ \"\$(q 2 \"select pg_is_in_recovery()\")\" = t ]" 20'

echo "== troca manual, sem testemunha =="
ha 1 testemunha desligar >/dev/null; ha 2 testemunha desligar >/dev/null
ha 2 tick
ha 1 rebaixar >/dev/null
confere "promover na reserva" 'ha 2 promover'
confere "promover no outro é recusado com um ativo no ar" '! ha 1 promover'
ha 1 tick; ha 2 tick
confere "o rebaixado vira réplica" '[ "$(q 1 "select pg_is_in_recovery()")" = t ]'
confere "desativar volta a servidor único" 'ha 2 desativar && [ ! -e "$T/s2/etc/papel" ] && [ "$(q 2 "select count(*) from t")" = 4 ]'

echo; [ "$FALHAS" = 0 ] && echo "TUDO CERTO" || { echo "$FALHAS FALHA(S)"; MANTER=1; }
exit "$FALHAS"
