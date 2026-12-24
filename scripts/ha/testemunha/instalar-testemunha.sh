#!/usr/bin/env bash
# =====================================================================================================================
#  Instalador da TESTEMUNHA da alta disponibilidade do Acamp Cristo (o terceiro voto)
#
#  Roda numa máquina pequena num terceiro lugar (por exemplo uma VM gratuita da OCI em São Paulo, com Ubuntu).
#  Ela não guarda dados do sistema: só o etcd, que vota em quem é o servidor ativo.
#
#  Antes: no servidor ativo, rode `sudo acamp-ha testemunha preparar …`; ele mostra um PACOTE.
#  Aqui:  sudo bash instalar-testemunha.sh            (e cole o pacote quando pedir)
#     ou: sudo bash instalar-testemunha.sh pacote.txt
#  Para remover: sudo bash instalar-testemunha.sh --remover
# =====================================================================================================================
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

ETCD_VERSAO=3.6.17
ETC=/etc/acamp-etcd
DADOS=/var/lib/acamp-etcd
USUARIO=acamp-etcd
UNIDADE=/etc/systemd/system/acamp-etcd.service

verde() { printf '\033[32m%s\033[0m\n' "$*"; }
aviso() { printf '\033[33m⚠ %s\033[0m\n' "$*"; }
falha() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || falha "rode como root: sudo bash $0"

# ---------- remover ----------
if [ "${1:-}" = "--remover" ]; then
  systemctl disable --now acamp-etcd >/dev/null 2>&1 || true
  rm -f "$UNIDADE"; systemctl daemon-reload
  rm -rf "$ETC" "$DADOS"
  verde "✓ testemunha removida (o etcd em /usr/local/bin e as regras do firewall ficaram)."
  exit 0
fi

# ---------- o pacote ----------
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
INICIO="-----INICIO PACOTE TESTEMUNHA ACAMP-----"
FIM="-----FIM PACOTE TESTEMUNHA ACAMP-----"
if [ -n "${1:-}" ]; then
  [ -r "$1" ] || falha "não consigo ler $1"
  sed -n "/^$INICIO\$/,/^$FIM\$/p" "$1" > "$TMP/pacote.txt"
else
  echo "Cole o pacote que o 'acamp-ha testemunha preparar' mostrou (da linha $INICIO até a linha $FIM):"
  : > "$TMP/pacote.txt"
  dentro=""
  while IFS= read -r linha; do
    linha="${linha%$'\r'}"
    [ "$linha" = "$INICIO" ] && dentro=1
    [ -n "$dentro" ] && echo "$linha" >> "$TMP/pacote.txt"
    [ "$linha" = "$FIM" ] && break
  done
fi
grep -qx -- "$FIM" "$TMP/pacote.txt" || falha "pacote incompleto: copie da linha $INICIO até a linha $FIM."
grep -v -- '-----' "$TMP/pacote.txt" | base64 -d > "$TMP/pacote.tgz" 2>/dev/null || falha "pacote corrompido (base64)."
# só os arquivos esperados, sem caminhos estranhos
for f in $(tar tzf "$TMP/pacote.tgz" 2>/dev/null || echo "?"); do
  case "$f" in ./|./ca.crt|./membro.crt|./membro.key|./etcd.yml) ;; *) falha "pacote com conteúdo inesperado ($f)." ;; esac
done
mkdir -p "$TMP/p"; tar xzf "$TMP/pacote.tgz" -C "$TMP/p" --no-same-owner
for f in ca.crt membro.crt membro.key etcd.yml; do [ -s "$TMP/p/$f" ] || falha "pacote sem $f."; done

NOME=$(awk '/^name:/{print $2}' "$TMP/p/etcd.yml")
MEU_IP=$(awk -F'https://|:2379' '/^listen-client-urls:/{print $2}' "$TMP/p/etcd.yml")
CLUSTER=$(awk '/^initial-cluster:/{print $2}' "$TMP/p/etcd.yml")
OUTROS_IPS=$(echo "$CLUSTER" | tr ',' '\n' | grep -v "^$NOME=" | sed -E 's#.*https://([0-9.]+):2380#\1#' || true)
[ -n "$NOME" ] && [ -n "$MEU_IP" ] && [ -n "$OUTROS_IPS" ] || falha "etcd.yml do pacote está estranho."
echo "Esta máquina será o voto $NOME no IP $MEU_IP; os servidores: $(echo $OUTROS_IPS)."

if command -v ip >/dev/null && ! ip -o addr show | grep -q " $MEU_IP/"; then
  aviso "Esta máquina ainda não tem o IP $MEU_IP (a VPN está ligada?). O etcd fica tentando subir até ele aparecer."
fi

# ---------- etcd ----------
case "$(uname -m)" in
  x86_64) ARQ=amd64; SHA=5c6365e03d0c81f605458f3f9a115f6daaebca08d1fb42d3ab0f1a38fd30909c ;;
  aarch64) ARQ=arm64; SHA=cb49ad3c3a722957c8ddfd77870539f7db89d00c2a970c014dead2cb62792814 ;;
  *) falha "arquitetura não suportada: $(uname -m)" ;;
esac
if [ "$(etcd --version 2>/dev/null | awk '/^etcd Version/{print $3}')" != "$ETCD_VERSAO" ]; then
  echo "Baixando o etcd $ETCD_VERSAO ($ARQ)…"
  ARQUIVO="etcd-v$ETCD_VERSAO-linux-$ARQ"
  curl -fsSL -o "$TMP/etcd.tgz" "https://github.com/etcd-io/etcd/releases/download/v$ETCD_VERSAO/$ARQUIVO.tar.gz"
  echo "$SHA  $TMP/etcd.tgz" | sha256sum -c --quiet - || falha "o arquivo baixado do etcd não confere (sha256)."
  tar xzf "$TMP/etcd.tgz" -C "$TMP"
  install -m 755 "$TMP/$ARQUIVO/etcd" "$TMP/$ARQUIVO/etcdctl" /usr/local/bin/
fi
verde "✓ etcd $ETCD_VERSAO"

# ---------- arquivos ----------
id "$USUARIO" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$DADOS" --shell /usr/sbin/nologin "$USUARIO"
systemctl stop acamp-etcd >/dev/null 2>&1 || true
install -d -m 750 -o root -g "$USUARIO" "$ETC"
install -m 644 "$TMP/p/ca.crt" "$ETC/ca.crt"
install -m 644 "$TMP/p/membro.crt" "$ETC/membro.crt"
install -m 640 -o root -g "$USUARIO" "$TMP/p/membro.key" "$ETC/membro.key"
# pacote novo (outro preparar): começa do zero. O mesmo pacote de novo (p.ex. para atualizar o etcd): mantém os dados,
# senão este voto "esqueceria" em quem já votou.
if ! cmp -s "$TMP/p/etcd.yml" "$ETC/etcd.yml"; then rm -rf "$DADOS"; fi
install -m 644 "$TMP/p/etcd.yml" "$ETC/etcd.yml"
install -d -m 700 -o "$USUARIO" -g "$USUARIO" "$DADOS"
cat > "$UNIDADE" <<'UNIT'
[Unit]
Description=Acamp Cristo: etcd: a testemunha (terceiro voto) da alta disponibilidade
Wants=network-online.target
After=network-online.target

[Service]
User=acamp-etcd
Group=acamp-etcd
ExecStart=/usr/local/bin/etcd --config-file /etc/acamp-etcd/etcd.yml
Restart=always
RestartSec=10
LimitNOFILE=65536
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
verde "✓ arquivos e serviço"

# ---------- firewall: só os dois servidores chegam ao etcd ----------
# As imagens Ubuntu da OCI vêm com iptables bloqueando tudo menos o SSH (/etc/iptables/rules.v4).
# Lembre também de liberar as portas na Security List da VCN (veja docs/alta-disponibilidade.md).
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
  for ip in $OUTROS_IPS; do ufw allow proto tcp from "$ip" to any port 2379,2380 >/dev/null; done
  verde "✓ ufw: portas 2379 e 2380 liberadas só para $(echo $OUTROS_IPS)"
elif command -v iptables >/dev/null; then
  for ip in $OUTROS_IPS; do
    iptables -C INPUT -s "$ip" -p tcp -m multiport --dports 2379,2380 -j ACCEPT 2>/dev/null ||
      iptables -I INPUT 1 -s "$ip" -p tcp -m multiport --dports 2379,2380 -j ACCEPT
  done
  if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1 || true
  elif [ -d /etc/iptables ]; then iptables-save > /etc/iptables/rules.v4
  else aviso "não achei como gravar as regras do iptables para depois de reiniciar (instale iptables-persistent)."
  fi
  verde "✓ iptables: portas 2379 e 2380 liberadas só para $(echo $OUTROS_IPS)"
else
  aviso "sem ufw nem iptables: confira o firewall à mão (portas 2379 e 2380, só dos dois servidores)."
fi

# ---------- liga ----------
systemctl enable --now acamp-etcd >/dev/null 2>&1
echo "Esperando os outros votos (até 1 min)…"
CTL=(timeout 8 etcdctl --endpoints="https://$MEU_IP:2379" --cacert="$ETC/ca.crt" --cert="$ETC/membro.crt" --key="$ETC/membro.key" --dial-timeout=3s --command-timeout=5s)
ok=""
for _ in $(seq 1 12); do
  if "${CTL[@]}" endpoint health >/dev/null 2>&1; then ok=1; break; fi
  sleep 5
done
if [ -n "$ok" ]; then
  verde "✓ testemunha no ar e com maioria."
  "${CTL[@]}" member list -w table 2>/dev/null || true
else
  aviso "o etcd daqui ainda não tem maioria: os servidores já rodaram o preparar/entrar? A VPN alcança $(echo $OUTROS_IPS)?"
  echo "  Veja: journalctl -u acamp-etcd -n 30"
fi
echo
echo "Confira num dos servidores: sudo acamp-ha testemunha estado"
