# Acamp Cristo

Sistema único e multi-tenant para gerenciar acampamentos.

| Etapa | Módulo | Situação |
|---|---|---|
| 1 | Fundação: acampamentos, login, perfis, auditoria, isolamento | pronta (primeira versão) |
| 2 | Pré-fichas | primeira versão: formulário público (`/<acampamento>/inscricao`), fila, status, recusas e histórico |
| 3 | Núcleos | primeira versão: áreas e responsáveis, ficha do neocampista em papel e online |
| 4 | Quadrante | primeira versão: servos e inscrição, formações, pagamentos, Cerco, tribos, evangelização e relatórios |

## Instalar (Linux com Docker)

```bash
git clone https://github.com/ecruz-acamps/acamp-cristo.git
cd acamp-cristo
./instalar.sh
```

O script oferece instalar o Docker se faltar, gera as senhas em `.env`, sobe os containers e pede os dados do primeiro
acampamento. Para atualizar, `git pull && ./instalar.sh`: ele faz backup do banco em `backups/` antes de reconstruir.
Os backups ficam na própria máquina e não são apagados sozinhos; copie para outro lugar.

A aplicação escuta em `127.0.0.1:4005`; publique pelo túnel Cloudflare.

Para acessar pela rede local, rode `./instalar.sh --rede` e abra `http://IP-DO-SERVIDOR:4005`.
O tráfego vai sem criptografia: use só em rede confiável e não abra a porta para a internet. `./instalar.sh --local` desfaz.

## Atualizar pela tela

Configurações > Atualização. O botão aparece só para o e-mail em `ADMIN_PLATAFORMA` (no `.env`), porque vale para
todos os acampamentos. A aplicação apenas grava um pedido; o serviço `acamp-atualizar` do servidor (criado pelo
`./instalar.sh`) faz `git pull` e `./instalar.sh`. Ele roda como root: quem puder enviar código para o `main` deste
repositório pode executar comandos no servidor, então proteja a conta do GitHub com verificação em duas etapas.

## Backup, restauração e senhas

- **Backup automático:** o container `backup` grava um dump por dia em `backups/` e guarda 14 dias. Os arquivos são do
  root. **Copie-os para outra máquina**, junto com o `.env`: backup no mesmo disco não protege contra a perda do servidor.
- **Restaurar:** `sudo ./restaurar.sh backups/auto-AAAA-MM-DD.dump` (antes, ele salva o banco atual).
- **Senha esquecida:** o administrador redefine em Usuários e perfis. Se a pessoa está em mais de um acampamento, ou é o
  único administrador: `./redefinir-senha.sh email`. Não há recuperação por e-mail.

## Importar a fila do app antigo

Uma instância antiga corresponde a um acampamento. Crie o acampamento novo antes.

```bash
# na pasta do app antigo (ajuste usuário e banco se o .env for diferente)
docker compose exec -T db pg_dump -U prefichas -Fc prefichas > /tmp/antigo.dump

# na pasta deste projeto: restaura numa base temporária
docker compose exec -T db createdb -U postgres antigo
docker compose exec -T db pg_restore -U postgres -d antigo --no-owner --no-privileges < /tmp/antigo.dump

# simule, confira os números e depois rode sem --simular
docker compose run --rm \
  -e ORIGEM_DATABASE_URL="postgres://postgres:SENHA_POSTGRES@db:5432/antigo" \
  -e DATABASE_ADMIN_URL="postgres://postgres:SENHA_POSTGRES@db:5432/acamp" \
  migrar npm run importar-prefichas -- meu-acampamento --simular

# depois de importar, apague as cópias (têm dados pessoais)
docker compose exec -T db dropdb -U postgres antigo && rm /tmp/antigo.dump
```

Vêm: núcleos e suas áreas, edições, tribos, fichas, data e ordem da fila, status, modalidades, termos e histórico.
**Não** vêm: contas de participantes e da equipe, preferências, fotos e certidões.
Na virada: pare o formulário antigo, importe e só então divulgue o novo.

## Fichas dos neocampistas

Em cada edição, **Fichas dos neocampistas** cadastra a ficha de papel (cria a pessoa e a inclui) ou completa a de quem
veio da fila: nº, núcleo, altura, peso, camiseta e pagamento. **Desistiu** libera o número e registra o motivo.
Ainda não há upload da ficha preenchida nem do comprovante PIX.

## Ficha online

Menu **Fichas online**, por edição:

1. Quem edita pré-fichas **abre** a ficha online e **cria os cartões** (faixa de números por núcleo).
2. O responsável do núcleo imprime os cartões (nº, contra-senha e endereço) e entrega.
3. A pessoa preenche em `/<acampamento>/ficha/<código>`, envia a selfie e aceita os termos.
4. O responsável confere e **aprova** (a pessoa entra na edição com o mesmo nº), **devolve** ou registra **desistência**.

O responsável vê só os núcleos ligados a ele. A selfie fica no banco, então entra no backup.
O PDF é pelo botão de imprimir do navegador. Não há avisos por WhatsApp nem QR Code Pix.
O endereço precisa ser acessível de fora para a pessoa preencher em casa (túnel ou proxy com HTTPS).

## Regras para servir

Valem ao incluir um servo e ao voltar alguém para ativo:

- **Neocampista** de edição ainda não encerrada não serve. Não há liberação.
- **Geladeira** (na tela da pessoa, só administrador): impede até a data escolhida. Os demais não veem o motivo.
- **Líder** na edição imediatamente anterior da mesma modalidade, ainda não encerrada, precisa de liberação.
- **Setor repetido:** aviso quando a pessoa serviu 2 vezes ou mais seguidas no mesmo setor. Não impede.

Geladeira e liderança anterior podem ser liberadas pelo administrador, informando quem autorizou.

## Configurações e pessoas

Começando do zero: entre como administrador, revise os **termos** e as **modalidades** em Configurações (os termos que
vêm no sistema são um resumo), ajuste tribos e setores e cadastre as **Pessoas**. Só o administrador bloqueia alguém.

## Quadrante

- **Servos e setores:** por edição; respostas (sim, não, desistiu) e camiseta.
- **Coordenador de setor:** dê o perfil ligando o login à pessoa já cadastrada. Ele vê o setor onde é coordenador ou
  auxiliar em edição aberta.
- **Formações e pagamentos:** presença nas 3 formações com motivo da falta; valor pela regra do setor ou combinado.
  Só quem vê o quadrante inteiro enxerga pagamentos. Edição encerrada não aceita lançamentos.
- **Cerco de Jericó:** escala das 24 horas por edição, com vagas por hora e link secreto para os servos escolherem.
  Começa fechado. Quem tem o link vê nome e setor dos servos e pode trocar o horário de qualquer um deles.
- **Tribos:** sorteio equilibrando sexo, quantidade e idade; líderes (setor Líderes); travas entre campistas ou com um
  líder, valendo também na troca manual.
- **Falta:** sorteio de tribos, geladeira e demais bloqueios, inscrição pública de servos,
  evangelização, exportação e importação do Quadrante antigo.

## Importar o Quadrante antigo

Baixe uma cópia do banco no app antigo (Configurações, backup) e rode, primeiro em simulação:

    DATABASE_ADMIN_URL=... npm run importar-quadrante -- <slug> quadrante.db --simular

Se for importar as pré-fichas, faça isso antes: servos são ligados às fichas por nome e telefone. A importação traz
pessoas, setores, edições, servos, formações, pagamentos, Cerco e líderes de tribo. **Não traz** fichas de
neocampistas, logins, geladeira, evangelização, fotos nem inscrições de servos. No fim, confira os avisos.

## Regras de isolamento

- Todo dado de acampamento tem `acampamento_id` e RLS; a aplicação conecta como `acamp_app`, sem poder ignorar o RLS.
- Consultas passam por `noContexto()`; páginas e ações passam por `exigirAcesso()`.
- Tabela nova: incluir `acampamento_id`, política RLS, grant e teste em `tests/`.
- Pessoa é cadastrada por acampamento; só o login (e-mail e senha) é global.

## Fila, equipe e Quadrante: rotinas

- **Fila:** filtro por coluna (como no Excel), **Resumo por cidade** com CSV, **Revisar modalidade**, retirar da fila com justificativa, certidão anexada pela equipe.
- **Acampamentos antigos:** em Edições, marque "Já aconteceu" ao criar e use **Registrar quem fez**.
- **Núcleos:** **Dividir cidade por bairros**; no controle por núcleo dá para digitar as fichas de papel (em branco, o sistema calcula).
- **Quadrante:** excluir os integrantes de um setor; apagar o preenchimento de um cartão online enviado por engano.
- **Logo da ficha impressa:** Configurações → Logo e cores.

## Cadastro da equipe

Desligado por padrão. Ligue em Configurações → Geral; a pessoa pede acesso em `/<acampamento>/cadastro-equipe`, confirma o e-mail e um administrador libera em Usuários, escolhendo o perfil. Depende do SMTP e do endereço público.

## Avisos no celular e app instalável

Ligue em Configurações → Geral. O participante ativa em **Minha conta**; o aviso não leva dado pessoal. Exige HTTPS (no iPhone, a página precisa estar na Tela de Início). As chaves de envio são criadas sozinhas e guardadas no banco. O navegador também oferece instalar o sistema como app.

## Não veio dos sistemas antigos

- Tela de licença.

## Alta disponibilidade

Segundo servidor com troca automática: veja [docs/alta-disponibilidade.md](docs/alta-disponibilidade.md).

## Aparência, ordem e mensagem do cartão

- Configurações → Logo e cores: logo em PNG (reduzida no navegador) e duas cores por acampamento. Cores sem contraste são recusadas.
- Edições: as setas ↑↓ definem a ordem das missões nas listas e no seletor.
- Configurações → Pix e WhatsApp: texto usado em "Copiar mensagem" e "WhatsApp" das fichas online.

## Login em duas etapas

Cada pessoa liga em **Minha senha** (`/conta`), com um aplicativo autenticador, e recebe 8 códigos de reserva. Redefinir a senha não desliga. Se perder o celular e os códigos, o responsável pelo servidor roda `./desligar-duas-etapas.sh email`. O servidor precisa estar com o relógio certo.

## Link de acompanhamento

Com o WhatsApp ativo e o endereço público informado, quem envia a pré-ficha recebe o link de acompanhamento (no máximo 2 mensagens por hora para o mesmo número). O texto é editável em Configurações → Pix e WhatsApp.

## Conta do participante

Em `/<acampamento>/minha-conta`: criar conta (CPF, e-mail e senha), fazer a pré-ficha, ver a posição na fila, atualizar o contato, trocar a foto e desistir. Criar a conta não dá acesso a fichas antigas do mesmo CPF: o vínculo é feito pelo link de acompanhamento ou pela coordenação, no detalhe da pré-ficha. Conta obrigatória é uma opção em Configurações → Geral. "Esqueci minha senha" depende do SMTP.

## PDF da ficha online

No detalhe da ficha online, **PDF da ficha** gera o A4 com selfie, respostas, responsáveis e termos aceitos.

## Importar pré-fichas, Nunca serviram e excluir edição

- **Importar planilha** (botão na fila, só administrador): CSV ou Excel, com modelo para baixar. Primeiro confere e mostra o que entra; grava só depois de confirmar, e o lote pode ser desfeito. Não cria conta de participante para quem foi importado.
- **Nunca serviram** (menu): quem foi campista e nunca serviu até uma missão ser encerrada.
- **Encerrar** e **excluir** edição são só do administrador. Excluir pede o número da edição e não tem volta.

## Login com Google e Microsoft

Opcional, inclusive obrigando os administradores: veja `docs/login-externo.md`.

## São Piozinho

Assistente com o Gemini que responde sobre a fila, pessoas e acampamentos sem enviar o banco para fora: veja `docs/sao-piozinho.md`.

O mascote **São Piozinho** (`public/sao-piozinho.svg`) fica no canto das telas do acampamento; cada pessoa pode escondê-lo.

## Testes

Use um banco descartável já migrado e rode `npm test` com `DATABASE_ADMIN_URL` e `DATABASE_URL`.

## Inscrição de servos

Em Edições → Quadrante → **Inscrição de servos**, informe as datas e deixe como "Aberta". O endereço mostrado é o formulário público.
Na triagem, escolha o cadastro existente (ou pessoa nova) e o setor: a pessoa entra no quadrante, respeitando geladeira e demais regras.
As perguntas são editadas em Configurações. Neocampista de edição ainda não encerrada não consegue se inscrever.

## Relatórios

No menu **Relatórios**: por edição (camisetas, inclusive por tribo, financeiro e cidades, com impressão) e, no geral,
totais por edição e histórico de quem foi coordenador, auxiliar ou apoio (edições encerradas).

## Evangelização

Em Edições → Quadrante → **Evangelização**. Antes, abra "Cidades vizinhas" e carregue (ou cadastre) as cidades.
Marque quem tem carro, sugira as equipes, ajuste à mão, sorteie as casas, feche a distribuição e imprima.
Entram os servos ativos do setor EVANGELIZAÇÃO e todos os campistas da edição. Coordenador, auxiliar e apoio não
entram na sugestão automática. Equipe ou casa movida à mão é mantida nas próximas sugestões e sorteios.

## Missões liberadas, reabertura, cartões e CEP

- **Missões liberadas:** em Usuários, o administrador geral marca as missões que cada pessoa enxerga. Sem nenhuma marcada, ela vê todas. O histórico de cada servo continua completo.
- **Reabrir missão:** só o administrador geral. Os neocampistas voltam a “Confirmado”.
- **Cartão da ficha online:** quando a pessoa desiste ou sai da missão, o cartão volta a “não preenchida”, com a mesma contra-senha.
- **CEP:** os formulários completam rua, bairro e cidade (ViaCEP e, se falhar, BrasilAPI). O servidor precisa de saída para a internet.

## Casais e preferência do cônjuge

- A pré-ficha pede CPF. Na modalidade **Casais** pede também o CPF do cônjuge e a certidão. Em Configurações → Geral se escolhe se o cônjuge precisa já ser campista, se os dois precisam do Sênior e se a certidão é obrigatória.
- Em um acampamento novo, sem histórico, ninguém passa pela conferência: desligue essas exigências até haver campistas cadastrados.
- **Preferência:** quando um dos cônjuges ligados faz o acampamento, o outro ganha ★ nas edições seguintes (2 por padrão). A equipe liga os cônjuges, registra ou revoga a preferência na pré-ficha.

## Senha esquecida e auditoria

- **Esqueci minha senha:** o administrador da plataforma informa o endereço público e o SMTP em **Administrar acampamentos > Login Google e Microsoft, endereço e e-mail**. No Gmail use uma senha de app. Sem isso a tela orienta a falar com o administrador.
- **Auditoria:** menu Auditoria, só para o administrador geral.

## Fotos e ficha impressa

- **Foto:** opcional na inscrição; a equipe envia, troca ou remove no detalhe da pré-ficha. No Quadrante aparece para quem tem o mesmo CPF; sem ela, vale a selfie da ficha online.
- **Impressão:** botão Imprimir no detalhe da pré-ficha. O cabeçalho se ajusta em Configurações → Geral (sem logotipo).

## Pix e WhatsApp

Tudo em **Configurações → Pix e WhatsApp**, por acampamento.

- **Pix:** cole o "copia e cola" do banco. Depois de enviar a ficha online, a pessoa vê o QR Code e o código.
- **WhatsApp:** usa a conta da Orkesio (`suaconta.orkesio.dev`), com token e ID da inbox. Avisa a pessoa quando a ficha é aprovada ou devolvida e o núcleo quando é preenchida ou corrigida. As mensagens podem ser editadas.
- **Comprovantes:** exige o endereço público com HTTPS (informado no painel da plataforma). Com o recebimento ligado, a foto ou o PDF enviado ao WhatsApp entra na ficha; o que não for identificado fica em **Comprovantes**, para ligar à mão. A conferência do pagamento continua sendo manual.
- O token e o segredo do webhook ficam no banco: proteja o acesso ao servidor e às cópias dele.

## Vários acampamentos

Em **/plataforma** (link "Administrar acampamentos" na página inicial) o administrador da plataforma cria e renomeia acampamentos. Ele não enxerga os dados de dentro de um acampamento sem ser usuário dele. Numa instalação existente, a primeira conta criada recebe esse papel. Para dar ou tirar: `npm run plataforma -- email [--remover]`.

## Ligações entre os módulos

- A aprovação da ficha online acha a pré-ficha pelo CPF.
- Pagamento conferido e comprovante do WhatsApp aparecem na ficha do neocampista.
- **Retirar da missão** devolve a pessoa à fila, na posição que tinha, e libera o cartão, sem comprovante nem pagamento da pessoa anterior.
- A consulta de fichas por núcleo que a Governança pede a um sistema externo **não** é oferecida.
