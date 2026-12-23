-- Administrador da plataforma: cria e renomeia acampamentos. A marca só é dada no servidor
-- (scripts/plataforma.mjs); a aplicação não tem acesso de escrita em app.conta.
alter table app.conta add column plataforma boolean not null default false;
-- Instalação que já existe: a primeira conta é a criada pelo instalador.
update app.conta set plataforma = true where id = (select id from app.conta order by criado_em, email limit 1);

alter table app.acampamento add constraint slug_plataforma check (slug <> 'plataforma') not valid;

create function app.sou_plataforma() returns boolean language sql stable security definer set search_path = app, pg_temp as
  $$ select coalesce((select plataforma and not trocar_senha from conta where id = app.conta_atual()), false) $$;

-- Quem cria um acampamento liga o primeiro administrador sem ser membro dele.
create or replace function app.proteger_vinculo() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and new.conta_id is distinct from (case when tg_op = 'UPDATE' then old.conta_id end)
     and not app.tem_permissao(array['*','usuarios.gerenciar']) and not app.sou_plataforma() then
    raise exception 'Só quem gerencia usuários liga ou desliga um login';
  end if;
  return new;
end $$;

-- Só números e nomes: o administrador da plataforma não lê os dados de dentro dos acampamentos.
create function app.plataforma_listar() returns table (id uuid, slug text, nome text, criado_em timestamptz, usuarios bigint, administradores text)
language sql stable security definer set search_path = app, pg_temp as $$
  select a.id, a.slug, a.nome, a.criado_em,
    (select count(*) from pessoa p where p.acampamento_id = a.id and p.conta_id is not null),
    (select string_agg(distinct c.email, ', ') from pessoa p join conta c on c.id = p.conta_id
       join pessoa_perfil pp on pp.pessoa_id = p.id join perfil f on f.id = pp.perfil_id
       where p.acampamento_id = a.id and '*' = any(f.permissoes))
  from acampamento a where app.sou_plataforma() order by a.nome
$$;

create function app.plataforma_criar(p_slug text, p_nome text, p_email text, p_admin text, p_hash text, p_perfis jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare a uuid; c uuid; pes uuid; perf uuid; n text; lista jsonb;
begin
  if not app.sou_plataforma() then raise exception 'sem permissão'; end if;
  insert into acampamento (slug, nome) values (p_slug, p_nome) returning id into a;
  c := app.conta_obter_ou_criar(p_email, p_hash);
  insert into pessoa (acampamento_id, conta_id, nome) values (a, c, p_admin) returning id into pes;
  for n, lista in select * from jsonb_each(p_perfis) loop
    insert into perfil (acampamento_id, nome, permissoes) values (a, n, array(select jsonb_array_elements_text(lista))) returning id into perf;
    if n = 'Administrador' then insert into pessoa_perfil values (a, pes, perf); end if;
  end loop;
  insert into auditoria (acampamento_id, conta_id, acao, detalhe) values (a, app.conta_atual(), 'plataforma.criar', jsonb_build_object('admin', p_email));
  return a;
end $$;

create function app.plataforma_renomear(p_id uuid, p_nome text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not app.sou_plataforma() then return false; end if;
  update acampamento set nome = p_nome where id = p_id;
  if not found then return false; end if;
  insert into auditoria (acampamento_id, conta_id, acao, detalhe) values (p_id, app.conta_atual(), 'plataforma.renomear', jsonb_build_object('nome', p_nome));
  return true;
end $$;

revoke all on function app.sou_plataforma(), app.plataforma_listar(), app.plataforma_criar(text,text,text,text,text,jsonb), app.plataforma_renomear(uuid,text) from public;
grant execute on function app.sou_plataforma(), app.plataforma_listar(), app.plataforma_criar(text,text,text,text,text,jsonb), app.plataforma_renomear(uuid,text) to acamp_app;
