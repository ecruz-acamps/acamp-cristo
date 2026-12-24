# Login com Google Workspace e Microsoft Entra ID

Só entra quem **já tem conta** no sistema, com o **mesmo e-mail** (no Entra, o nome de usuário, ex.: `nome@dominio.org`).
As permissões continuam no sistema. Pode ligar um provedor ou os dois.

Antes: preencha `URL_PUBLICA` no `.env` com o endereço `https://` do sistema.

## Google

1. Em console.cloud.google.com, com a conta da entidade, crie um projeto.
2. Google Auth Platform: público **Interno** (só contas da organização).
3. Clientes > Criar cliente > **Aplicativo da Web**.
4. URI de redirecionamento autorizado: `https://SEU-ENDERECO/api/sso/google/retorno`
5. No `.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_DOMINIO` (o domínio do Workspace, ex.: `dominio.org`).

## Microsoft Entra ID

1. Entra admin center > Registros de aplicativo > Novo registro.
2. Tipos de conta: **somente este diretório** (locatário único).
3. URI de redirecionamento, plataforma **Web**: `https://SEU-ENDERECO/api/sso/microsoft/retorno`
4. Certificados e segredos > Novo segredo do cliente. Copie o **valor** (só aparece uma vez) e anote o vencimento.
5. No `.env`: `ENTRA_TENANT_ID` (ID do diretório), `ENTRA_CLIENT_ID` (ID do aplicativo) e `ENTRA_CLIENT_SECRET`.

Depois de editar o `.env`: `sudo ./instalar.sh`

## Obrigar os administradores

Vale para quem tem acesso total ou gerencia usuários, e para o administrador da plataforma.

1. **Primeiro** entre uma vez pelo botão do Google ou da Microsoft e confirme que funciona.
2. Escolha a **conta de emergência**: um administrador que continua entrando com senha. Use senha longa e ligue as duas etapas.
3. No `.env`: `CONTA_EMERGENCIA=email-dela` e `SSO_OBRIGATORIO_ADMIN=1`, e rode `sudo ./instalar.sh`.

## Saiba que

- Pelo Google/Microsoft o sistema não pede o código de duas etapas dele: **exija MFA no próprio provedor**.
- Bloquear a pessoa no provedor impede novos logins por ele. Uma sessão já aberta dura até 12 horas, e a senha local,
  se existir, continua valendo para quem não é administrador. Para cortar o acesso, remova também o perfil no sistema.
- Ligar a obrigação não derruba sessões já abertas.
