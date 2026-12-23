-- Conta do participante, por acampamento. O app não lê estas tabelas: só chega a elas pelas funções abaixo.
create table app.participante (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  cpf text not null check (cpf ~ '^[0-9]{11}$'),
  email text not null check (email = lower(email) and length(email) <= 200),
  senha_hash text not null,
  criado_em timestamptz not null default now(),
  unique (acampamento_id, cpf), unique (acampamento_id, email), unique (acampamento_id, id)
);
create table app.participante_sessao (
  token_hash text primary key, participante_id uuid not null references app.participante on delete cascade, expira_em timestamptz not null);
create table app.participante_redefinicao (
  token_hash text primary key, participante_id uuid not null references app.participante on delete cascade, expira_em timestamptz not null);
alter table app.participante enable row level security;
alter table app.participante_sessao enable row level security;
alter table app.participante_redefinicao enable row level security;

alter table app.pre_ficha add column participante_id uuid,
  add foreign key (acampamento_id, participante_id) references app.participante (acampamento_id, id) on delete set null (participante_id);
create index on app.pre_ficha (participante_id);
alter table app.acampamento add column conta_obrigatoria boolean not null default false;
grant update (conta_obrigatoria) on app.acampamento to acamp_app;

-- quem é o dono da sessão, neste acampamento
create function app.part_id(p_slug text, p_sessao text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select p.id from participante_sessao s join participante p on p.id = s.participante_id join acampamento a on a.id = p.acampamento_id
  where a.slug = p_slug and s.token_hash = p_sessao and s.expira_em > now()
$$;
create function app.part_criar(p_slug text, p_cpf text, p_email text, p_senha text) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare a uuid; v uuid;
begin
  select id into a from acampamento where slug = p_slug;
  if a is null then return null; end if;
  insert into participante (acampamento_id, cpf, email, senha_hash) values (a, p_cpf, p_email, p_senha)
    on conflict do nothing returning id into v;
  return v;
end $$;
-- entra por CPF ou e-mail
create function app.part_login(p_slug text, p_login text) returns table (id uuid, senha_hash text)
language sql stable security definer set search_path = app, pg_temp as $$
  select p.id, p.senha_hash from participante p join acampamento a on a.id = p.acampamento_id
  where a.slug = p_slug and (p.email = p_login or p.cpf = p_login)
$$;
create function app.part_sessao_criar(p_hash text, p_id uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from participante_sessao where expira_em < now();
  insert into participante_sessao values (p_hash, p_id, now() + interval '12 hours');
$$;
create function app.part_sair(p_hash text) returns void language sql security definer set search_path = app, pg_temp as
  $$ delete from participante_sessao where token_hash = p_hash $$;

-- Dados da conta e da pré-ficha mais recente. Devolve o hash do link de acompanhamento, que o servidor usa
-- nas mesmas funções da página de acompanhamento.
create function app.part_eu(p_slug text, p_sessao text) returns table (cpf text, email text, senha_hash text, ficha bigint, acesso text, status text)
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.part_id(p_slug, p_sessao); f bigint;
begin
  if v is null then return; end if;
  select x.id into f from pre_ficha x where x.participante_id = v order by x.criado_em desc, x.id desc limit 1;
  -- ficha sem link (criada pela equipe ou importada): ganha um identificador que nenhum link reproduz
  update pre_ficha x set acesso_hash = gen_random_uuid()::text where x.id = f and x.acesso_hash is null;
  return query select p.cpf, p.email, p.senha_hash, x.id, x.acesso_hash, x.status
    from participante p left join pre_ficha x on x.id = f where p.id = v;
end $$;

-- Guarda na conta a pré-ficha de quem tem o link dela. Uma conta é de uma pessoa: o CPF precisa bater.
create function app.part_vincular(p_slug text, p_sessao text, p_acesso text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.part_id(p_slug, p_sessao);
begin
  if v is null then return false; end if;
  update pre_ficha f set participante_id = p.id from participante p
    where p.id = v and f.acampamento_id = p.acampamento_id and f.acesso_hash = p_acesso
      and (f.participante_id is null or f.participante_id = p.id)
      and regexp_replace(coalesce(f.dados->>'cpf', ''), '[^0-9]', '', 'g') in ('', p.cpf);
  return found;
end $$;

-- respostas da última pré-ficha, para não digitar tudo de novo
create function app.part_dados(p_slug text, p_sessao text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select f.dados || jsonb_build_object('nome_completo', f.nome_completo, 'data_nascimento', f.data_nascimento::text,
    'telefone', f.telefone, 'email', f.email, 'cidade', f.cidade, 'uf', f.uf)
  from pre_ficha f where f.participante_id = app.part_id(p_slug, p_sessao) order by f.criado_em desc, f.id desc limit 1
$$;
-- modalidades que o CPF da conta já fez
create function app.part_fez(p_slug text, p_sessao text) returns setof text language sql stable security definer set search_path = app, pg_temp as $$
  select distinct coalesce(e.modalidade, f.modalidade)
  from participante p join pre_ficha f on f.acampamento_id = p.acampamento_id
    and regexp_replace(coalesce(f.dados->>'cpf', ''), '[^0-9]', '', 'g') = p.cpf
    left join participacao x on x.pre_ficha_id = f.id
    left join edicao e on e.id = x.edicao_id and e.encerrada_em is not null
  where p.id = app.part_id(p_slug, p_sessao) and (e.id is not null or f.status = 'participou')
$$;

create function app.part_senha(p_slug text, p_sessao text, p_senha text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.part_id(p_slug, p_sessao);
begin
  if v is null then return false; end if;
  update participante set senha_hash = p_senha where id = v;
  delete from participante_sessao where participante_id = v and token_hash <> p_sessao;
  return true;
end $$;
create function app.part_redefinir_pedir(p_slug text, p_login text, p_hash text) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare p record;
begin
  delete from participante_redefinicao where expira_em < now();
  select x.id, x.email into p from participante x join acampamento a on a.id = x.acampamento_id
    where a.slug = p_slug and (x.email = p_login or x.cpf = p_login);
  if p.id is null or not app.permitir_envio('part-redefinir:' || p.id, 3) then return null; end if;
  insert into participante_redefinicao values (p_hash, p.id, now() + interval '1 hour');
  return p.email;
end $$;
create function app.part_redefinir_usar(p_slug text, p_hash text, p_senha text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  delete from participante_redefinicao r using participante p, acampamento a
    where r.token_hash = p_hash and r.expira_em > now() and p.id = r.participante_id and a.id = p.acampamento_id and a.slug = p_slug
    returning r.participante_id into v;
  if v is null then return false; end if;
  update participante set senha_hash = p_senha where id = v;
  delete from participante_sessao where participante_id = v;
  delete from participante_redefinicao where participante_id = v;
  return true;
end $$;

-- foto da pré-ficha da própria conta
create function app.part_foto(p_slug text, p_sessao text) returns bytea language sql stable security definer set search_path = app, pg_temp as $$
  select x.dados from foto_pre_ficha x join pre_ficha f on f.id = x.pre_ficha_id
  where f.participante_id = app.part_id(p_slug, p_sessao) order by f.criado_em desc, f.id desc limit 1
$$;
create function app.part_foto_gravar(p_slug text, p_sessao text, p_dados bytea) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare f record;
begin
  select x.id, x.acampamento_id into f from pre_ficha x where x.participante_id = app.part_id(p_slug, p_sessao)
    order by x.criado_em desc, x.id desc limit 1;
  if f.id is null then return false; end if;
  if p_dados is null then delete from foto_pre_ficha where pre_ficha_id = f.id;
  else insert into foto_pre_ficha (acampamento_id, pre_ficha_id, dados) values (f.acampamento_id, f.id, p_dados)
    on conflict (pre_ficha_id) do update set dados = excluded.dados, atualizada_em = now();
  end if;
  return true;
end $$;

-- ---------- equipe (quem edita pré-fichas) ----------
-- conta ligada à pré-ficha, ou a que tem o mesmo CPF
create function app.part_equipe(p_ficha bigint) returns table (id uuid, email text, vinculada boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select p.id, p.email, f.participante_id is not distinct from p.id
  from pre_ficha f join participante p on p.acampamento_id = f.acampamento_id
    and (p.id = f.participante_id or (f.participante_id is null and p.cpf = regexp_replace(coalesce(f.dados->>'cpf', ''), '[^0-9]', '', 'g')))
  where f.id = p_ficha and f.acampamento_id = app.acampamento_atual() and app.tem_permissao(array['*','prefichas.editar'])
$$;
create function app.part_equipe_agir(p_ficha bigint, p_acao text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare c record;
begin
  select * into c from app.part_equipe(p_ficha);
  if c.id is null then return false; end if;
  if p_acao = 'vincular' then update pre_ficha set participante_id = c.id where id = p_ficha;
  elsif p_acao = 'desvincular' then update pre_ficha set participante_id = null where id = p_ficha;
  elsif p_acao = 'excluir' then delete from participante where id = c.id;
  else return false;
  end if;
  insert into auditoria (acampamento_id, conta_id, acao, detalhe)
    values (app.acampamento_atual(), app.conta_atual(), 'participante.' || p_acao, jsonb_build_object('pre_ficha', p_ficha));
  return true;
end $$;

do $$ declare f text; begin
  foreach f in array array['part_id(text,text)','part_criar(text,text,text,text)','part_login(text,text)','part_sessao_criar(text,uuid)',
    'part_sair(text)','part_eu(text,text)','part_vincular(text,text,text)','part_dados(text,text)','part_fez(text,text)',
    'part_senha(text,text,text)','part_redefinir_pedir(text,text,text)','part_redefinir_usar(text,text,text)','part_foto(text,text)',
    'part_foto_gravar(text,text,bytea)','part_equipe(bigint)','part_equipe_agir(bigint,text)'] loop
    execute format('revoke all on function app.%s from public', f);
    execute format('grant execute on function app.%s to acamp_app', f);
  end loop;
end $$;
