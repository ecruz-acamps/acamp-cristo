-- Fundação multi-tenant. Cada acampamento é um tenant.
-- Roda como DONO do banco; a aplicação conecta como acamp_app, sujeita a RLS.
create schema if not exists app;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'acamp_app') then
    create role acamp_app nologin nosuperuser nobypassrls;
  end if;
end $$;

create function app.acampamento_atual() returns uuid language sql stable as
  $$ select nullif(current_setting('app.acampamento_id', true), '')::uuid $$;
create function app.conta_atual() returns uuid language sql stable as
  $$ select nullif(current_setting('app.conta_id', true), '')::uuid $$;

create table app.acampamento (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$' and slug not in ('login','sair','api')),
  nome text not null,
  criado_em timestamptz not null default now()
);

-- Login (global). Não guarda dado pessoal do acampamento.
create table app.conta (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  senha_hash text not null,
  criado_em timestamptz not null default now()
);

create table app.sessao (
  token_hash text primary key,
  conta_id uuid not null references app.conta on delete cascade,
  expira_em timestamptz not null
);

create table app.tentativa_login (email text not null, em timestamptz not null default now());
create index on app.tentativa_login (email, em);

-- Pessoa é POR acampamento: um não enxerga o que o outro cadastrou.
create table app.pessoa (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  conta_id uuid references app.conta,
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now(),
  unique (acampamento_id, id),
  unique (acampamento_id, conta_id)
);

create table app.perfil (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  nome text not null,
  permissoes text[] not null default '{}',
  unique (acampamento_id, id),
  unique (acampamento_id, nome)
);

create table app.pessoa_perfil (
  acampamento_id uuid not null,
  pessoa_id uuid not null,
  perfil_id uuid not null,
  primary key (pessoa_id, perfil_id),
  -- chaves compostas: impossível ligar pessoa de um acampamento a perfil de outro
  foreign key (acampamento_id, pessoa_id) references app.pessoa (acampamento_id, id) on delete cascade,
  foreign key (acampamento_id, perfil_id) references app.perfil (acampamento_id, id) on delete cascade
);

create table app.auditoria (
  id bigint generated always as identity primary key,
  acampamento_id uuid not null references app.acampamento on delete cascade,
  conta_id uuid,
  acao text not null,
  detalhe jsonb not null default '{}',
  em timestamptz not null default now()
);

alter table app.acampamento enable row level security;
alter table app.pessoa enable row level security;
alter table app.perfil enable row level security;
alter table app.pessoa_perfil enable row level security;
alter table app.auditoria enable row level security;

create policy do_tenant on app.acampamento for select to acamp_app using (id = app.acampamento_atual());
create policy do_tenant on app.pessoa to acamp_app
  using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.perfil to acamp_app
  using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.pessoa_perfil to acamp_app
  using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy ler on app.auditoria for select to acamp_app using (acampamento_id = app.acampamento_atual());
create policy gravar on app.auditoria for insert to acamp_app
  with check (acampamento_id = app.acampamento_atual() and conta_id = app.conta_atual());

-- A aplicação NÃO lê conta/sessão diretamente; só por estas funções.
create function app.login_buscar(p_email text) returns table (id uuid, senha_hash text, bloqueado boolean)
language sql security definer set search_path = app, pg_temp as $$
  select c.id, c.senha_hash,
    (select count(*) >= 5 from tentativa_login t where t.email = p_email and t.em > now() - interval '15 minutes')
  from (select 1) x left join conta c on c.email = p_email
$$;
create function app.login_falhou(p_email text) returns void
language sql security definer set search_path = app, pg_temp as
  $$ insert into tentativa_login (email) values (p_email) $$;
create function app.sessao_criar(p_hash text, p_conta uuid) returns void
language sql security definer set search_path = app, pg_temp as
  $$ insert into sessao values (p_hash, p_conta, now() + interval '12 hours') $$;
create function app.sessao_conta(p_hash text) returns uuid
language sql security definer set search_path = app, pg_temp as
  $$ select conta_id from sessao where token_hash = p_hash and expira_em > now() $$;
create function app.sessao_encerrar(p_hash text) returns void
language sql security definer set search_path = app, pg_temp as
  $$ delete from sessao where token_hash = p_hash $$;
create function app.meus_acampamentos() returns table (id uuid, slug text, nome text)
language sql security definer set search_path = app, pg_temp as $$
  select a.id, a.slug, a.nome from acampamento a join pessoa p on p.acampamento_id = a.id
  where p.conta_id = app.conta_atual() order by a.nome
$$;
-- Cria a conta só se o e-mail for novo. NUNCA altera a senha de uma conta existente.
create function app.conta_obter_ou_criar(p_email text, p_hash text) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  insert into conta (email, senha_hash) values (p_email, p_hash) on conflict (email) do nothing;
  select c.id into v from conta c where c.email = p_email;
  return v;
end $$;

revoke all on all functions in schema app from public;
grant usage on schema app to acamp_app;
grant execute on all functions in schema app to acamp_app;
grant select on app.acampamento to acamp_app;
grant select, insert, update, delete on app.pessoa, app.perfil, app.pessoa_perfil to acamp_app;
grant select, insert on app.auditoria to acamp_app;   -- auditoria não se altera nem se apaga
