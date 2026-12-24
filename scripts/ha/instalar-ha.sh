#!/usr/bin/env bash
# Instala as peças da alta disponibilidade que rodam fora do Docker. Não liga nada: quem liga é o "acamp-ha configurar".
# Chamado pelo instalar.sh e pela atualização da reserva. Uso (como root): instalar-ha.sh <pasta do sistema>
set -euo pipefail
raiz="${1:?uso: instalar-ha.sh <pasta do sistema>}"
[ "$(id -u)" = 0 ] || { echo "instalar-ha: precisa rodar como root" >&2; exit 2; }
command -v ssh-keygen >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq openssh-client
install -d -m 755 /etc/acamp-ha
printf '%s\n' "$raiz" > /etc/acamp-ha/pasta
# troca de uma vez: quem está rodando o arquivo antigo (vigia, guarda) não se perde
install -m 755 "$raiz/scripts/ha/acamp-ha" /usr/local/sbin/acamp-ha.novo && mv -f /usr/local/sbin/acamp-ha.novo /usr/local/sbin/acamp-ha
cp "$raiz"/scripts/ha/systemd/* /etc/systemd/system/
cat > /etc/systemd/system/acamp-ha-pedido.path <<UNIT
[Unit]
Description=Acamp Cristo: aguarda o pedido da tela de alta disponibilidade
[Path]
PathExists=$raiz/atualizacao/pedido/ha
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now acamp-ha-pedido.path >/dev/null 2>&1
systemctl is-active --quiet acamp-ha-guarda && systemctl restart acamp-ha-guarda || true
/usr/local/sbin/acamp-ha publicar-estado
