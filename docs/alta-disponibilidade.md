# Alta disponibilidade

Dois servidores em locais diferentes, ligados pela VPN, e uma **testemunha** (máquina pequena num terceiro lugar).

- **Ativo:** banco principal, sistema, backup e túnel Cloudflare ligados.
- **Reserva:** só o banco, recebendo a réplica contínua do PostgreSQL. Sistema e túnel parados.

Se o ativo cair, a reserva assume sozinha em cerca de 1 minuto, no mesmo endereço (o túnel passa a ligar nela). Quando
o servidor que caiu voltar, ele vira reserva sozinho. A réplica é assíncrona: numa queda pode se perder o que foi
gravado no último segundo.

## Antes de começar

- Dois servidores Linux com systemd e Docker, cada um com um **IP fixo na VPN**.
- Entre eles, pela VPN: **porta 22** (SSH, só SFTP) e **porta 5433** (réplica do banco). A réplica não usa TLS: quem
  cifra é a VPN. **Não publique a 5433 na internet.**
- **Túnel Cloudflare** de um destes dois jeitos: o serviço `cloudflared` já instalado no sistema (instale o mesmo
  túnel nos dois servidores), ou `CLOUDFLARE_TUNNEL_TOKEN=...` no `.env` do ativo. No segundo caso o `.env` vai sozinho
  para a reserva. No painel da Cloudflare o destino continua `http://localhost:4005`.
- Avisos por **e-mail**: usam o SMTP do `.env` e vão para o `ADMIN_PLATAFORMA`.

## Instalação

**1. Servidor 1** (o que está no ar):

    git pull && ./instalar.sh

**2. Servidor 2** (novo):

    git clone https://github.com/ecruz-acamps/acamp-cristo && cd acamp-cristo
    ./instalar.sh --reserva

No fim ele mostra a **chave do servidor 2** (uma linha `ssh-ed25519 …`).

**3. No servidor 1, pela tela:** Configurações › Alta disponibilidade. Preencha os nomes, o IP do servidor 2 e a chave
dele e clique em **Ligar**. A tela passa a mostrar a **chave do servidor 1**.

**4. No servidor 2, no terminal** (ele não tem tela, porque o sistema fica parado):

    sudo acamp-ha configurar --papel reserva --outro-ip IP-DO-SERVIDOR-1 \
      --este-nome "Servidor 2" --outro-nome "Servidor 1" --chave-outro "ssh-ed25519 …chave do servidor 1…"

O banco que existir no servidor 2 é guardado em `backups/` e substituído pela cópia do servidor 1. Em 1 ou 2 minutos a
tela do servidor 1 mostra o outro como `reserva` e a réplica `em dia`.

## Testemunha (liga a troca automática)

Sem ela a troca é manual. A testemunha não guarda dados do sistema, só quem é o ativo. Pode ser uma VM Ubuntu gratuita
(Oracle Cloud, por exemplo) que alcance os dois servidores por um caminho **independente** da VPN entre eles: se o
FortiGate fica no local de um dos servidores, use Tailscale ou WireGuard nos três. Libere as portas **2379 e 2380**
só para os dois servidores.

    # no ativo
    sudo acamp-ha testemunha preparar --ip-este IP-DO-SERVIDOR-1 --ip-testemunha IP-DA-TESTEMUNHA
    # na reserva
    sudo acamp-ha testemunha entrar
    # na testemunha: copie scripts/ha/testemunha/instalar-testemunha.sh, rode e cole o pacote que o preparar mostrou
    sudo bash instalar-testemunha.sh

Confira com `sudo acamp-ha testemunha estado`: 3 de 3 votos. O pacote contém a chave da testemunha; não envie por e-mail
nem cole em conversa.

## No dia a dia

| Para | Onde |
|---|---|
| Ver a situação | tela do ativo, ou `sudo acamp-ha estado` |
| Passar o sistema para o outro (manutenção, sem perder dados) | botão **Alternar** na tela do ativo |
| Assumir na mão (sem testemunha, ou quando não assumiu sozinho) | `sudo acamp-ha promover` no servidor que deve assumir |
| Atualizar | Configurações › Atualização, no ativo. A reserva se atualiza sozinha em seguida |
| Voltar a um servidor só | botão **Desativar** no ativo, e `sudo acamp-ha rebaixar` no outro |
| Registro do que aconteceu | `/var/log/acamp-ha.log` |

A reserva **não** assume sozinha quando a réplica já estava parada há mais de 2 minutos antes da queda, porque se
perderiam dados. Ela avisa, e a decisão é sua.

`promover --forcar` pode deixar dois servidores ativos. Use só com certeza de que o outro está desligado.

## Ensaio

`sudo bash testes/ha-simulado.sh` simula os dois servidores e a testemunha numa máquina só (precisa de PostgreSQL 16 e
etcd; não use num servidor com o sistema no ar).
