# Acamp Cristo

Sistema único e multi-tenant para gerenciar acampamentos.

| Etapa | Módulo | Situação |
|---|---|---|
| 1 | Fundação: acampamentos, login, perfis, auditoria, isolamento | pronta (primeira versão) |
| 2 | Pré-fichas | primeira versão: formulário público (`/<acampamento>/inscricao`), fila, status, recusas e histórico |
| 3 | Núcleos | a fazer |
| 4 | Quadrante | a fazer |
| 5 | Estatuto (opcional por acampamento) | a fazer |

## Subir com Docker

```bash
cp .env.example .env    # preencha as senhas
docker compose up -d --build
docker compose run --rm -e ADMIN_SENHA='uma-senha-forte' \
  -e DATABASE_ADMIN_URL="postgres://postgres:SENHA_POSTGRES@db:5432/acamp" \
  migrar npm run criar-acampamento -- meu-acampamento "Meu Acampamento" voce@exemplo.com "Seu Nome"
```

A aplicação escuta em `127.0.0.1:3000`; publique pelo túnel Cloudflare.

## Regras de isolamento

- Todo dado de acampamento tem `acampamento_id` e RLS; a aplicação conecta como `acamp_app`, sem poder ignorar o RLS.
- Consultas passam por `noContexto()`; páginas e ações passam por `exigirAcesso()`.
- Tabela nova: incluir `acampamento_id`, política RLS, grant e teste em `tests/`.
- Pessoa é cadastrada por acampamento; só o login (e-mail e senha) é global.

## Ainda falta

Nas pré-fichas: importar a fila antiga, conta do participante, casais e preferência de cônjuge, núcleos,
edições e tribos, fotos, certidão, avisos (WhatsApp/push), impressão e edição de modalidades e termos.

Na fundação: Troca e recuperação de senha, remoção de perfis e usuários, edição de perfis, backup.

## Testes

Use um banco descartável já migrado e rode `npm test` com `DATABASE_ADMIN_URL` e `DATABASE_URL`.
