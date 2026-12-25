# Login com Google Workspace e Microsoft Entra ID

Só entra quem **já tem conta** no sistema, com o **mesmo e-mail** (no Entra, o nome de usuário, ex.: `nome@dominio.org`).
As permissões continuam no sistema. Pode ligar um provedor ou os dois.

Tudo é preenchido no sistema: **Administrar acampamentos > Login Google e Microsoft, endereço e e-mail** (só o
administrador da plataforma). Comece pelo **endereço público** `https://`. Para salvar, a tela pede a sua senha.

## Google

1. Em console.cloud.google.com, com a conta da entidade, crie um projeto.
2. Google Auth Platform: público **Interno** (só contas da organização).
3. Clientes > Criar cliente > **Aplicativo da Web**.
4. URI de redirecionamento autorizado: `https://SEU-ENDERECO/api/sso/google/retorno`
5. Na tela: o ID do cliente, a chave secreta e o domínio do Workspace (ex.: `dominio.org`).

## Microsoft Entra ID

1. Entra admin center > Registros de aplicativo > Novo registro.
2. Tipos de conta: **somente este diretório** (locatário único).
3. URI de redirecionamento, plataforma **Web**: `https://SEU-ENDERECO/api/sso/microsoft/retorno`
4. Certificados e segredos > Novo segredo do cliente. Copie o **valor** (só aparece uma vez) e anote o vencimento.
5. Na tela: o ID do diretório, o ID do aplicativo e o valor do segredo. Vale na hora.

## Obrigar os administradores

Vale para quem tem acesso total ou gerencia usuários, e para o administrador da plataforma.

1. **Primeiro** entre uma vez, com a conta do administrador da plataforma, pelo botão do Google ou da Microsoft.
2. Escolha a **conta de emergência**: um administrador que continua entrando com senha. Use senha longa e ligue as duas etapas.
3. Na tela, informe a conta de emergência e marque a opção.

Para desligar pelo servidor, se ninguém conseguir entrar:

```bash
docker compose exec -T db psql -U postgres -d acamp -c "delete from app.config where chave='SSO_OBRIGATORIO_ADMIN'"
docker compose restart app
```

## Saiba que

- Pelo Google/Microsoft o sistema não pede o código de duas etapas dele: **exija MFA no próprio provedor**.
- Bloquear a pessoa no provedor impede novos logins por ele. Uma sessão já aberta dura até 12 horas, e a senha local,
  se existir, continua valendo para quem não é administrador. Para cortar o acesso, remova também o perfil no sistema.
- Ligar a obrigação não derruba sessões já abertas.
- Os segredos ficam cifrados no banco, com uma chave tirada da senha do banco (no `.env`). Guarde o `.env` junto do backup.
- O `.env` ainda vale para o que não foi preenchido na tela. Os avisos da **alta disponibilidade** leem o SMTP só do `.env`.
