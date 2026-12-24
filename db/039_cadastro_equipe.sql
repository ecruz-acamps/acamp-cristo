-- Cadastro da própria equipe: pede o acesso, confirma o e-mail e espera um administrador liberar.
-- A conta só nasce na liberação. Fica fechado até o administrador abrir.
alter table app.acampamento add column cadastro_equipe boolean not null default false;
grant update (cadastro_equipe) on app.acampamento to acamp_app;

create table app.pedido_acesso (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  nome text not null check (length(trim(nome)) between 3 and 120),
  email text not null check (email = lower(email)),
  senha_hash text not null,
  token_hash text,
  confirmado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (acampamento_id, email)
);
alter table app.pedido_acesso enable row level security;
create policy do_tenant on app.pedido_acesso to acamp_app
  using (acampamento_id = app.acampamento_atual() and app.tem_permissao(array['*','usuarios.gerenciar']));
grant select, delete on app.pedido_acesso to acamp_app;

create function app.cadastro_equipe_aberto(p_slug text) returns text language sql stable security definer set search_path = app, pg_temp as
  $$ select nome from acampamento where slug = p_slug and cadastro_equipe $$;

create function app.pedido_criar(p_slug text, p_nome text, p_email text, p_senha text, p_token text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare a uuid; n int;
begin
  select id into a from acampamento where slug = p_slug and cadastro_equipe;
  if a is null or not app.permitir_envio('equipe:' || p_email, 3) then return false; end if;
  delete from pedido_acesso where criado_em < now() - interval '30 days';
  if (select count(*) from pedido_acesso where acampamento_id = a) >= 200 then return false; end if;
  -- pedido já confirmado não é sobrescrito
  insert into pedido_acesso (acampamento_id, nome, email, senha_hash, token_hash) values (a, p_nome, p_email, p_senha, p_token)
    on conflict (acampamento_id, email) do update set nome = excluded.nome, senha_hash = excluded.senha_hash,
      token_hash = excluded.token_hash, criado_em = now() where pedido_acesso.confirmado_em is null;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Confirma o e-mail (link vale 24 horas) e devolve quem avisar.
create function app.pedido_confirmar(p_token text) returns table (nome text, email text, slug text, acampamento text, administradores text[])
language plpgsql security definer set search_path = app, pg_temp as $$
declare p pedido_acesso;
begin
  update pedido_acesso x set confirmado_em = now(), token_hash = null
    where x.token_hash = p_token and x.criado_em > now() - interval '24 hours' returning x.* into p;
  if p.id is null then return; end if;
  return query select p.nome, p.email, a.slug, a.nome,
    array(select distinct c.email from pessoa pe join conta c on c.id = pe.conta_id
      join pessoa_perfil pp on pp.pessoa_id = pe.id join perfil f on f.id = pp.perfil_id
      where pe.acampamento_id = a.id and '*' = any(f.permissoes))
    from acampamento a where a.id = p.acampamento_id;
end $$;

-- Cria a conta do pedido confirmado. Se o e-mail já tem conta, a senha dela continua valendo.
create function app.pedido_conta(p_id uuid) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare p pedido_acesso; v uuid;
begin
  select * into p from pedido_acesso where id = p_id and acampamento_id = app.acampamento_atual() and confirmado_em is not null;
  if p.id is null or not app.tem_permissao(array['*','usuarios.gerenciar']) then return null; end if;
  insert into conta (email, senha_hash) values (p.email, p.senha_hash) on conflict (email) do nothing;
  select id into v from conta where email = p.email;
  return v;
end $$;

revoke all on function app.cadastro_equipe_aberto(text), app.pedido_criar(text, text, text, text, text), app.pedido_confirmar(text), app.pedido_conta(uuid) from public;
grant execute on function app.cadastro_equipe_aberto(text), app.pedido_criar(text, text, text, text, text), app.pedido_confirmar(text), app.pedido_conta(uuid) to acamp_app;
