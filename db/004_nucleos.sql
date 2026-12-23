-- Núcleos: cidades/bairros e responsáveis. Quem só tem acesso de núcleo vê apenas a própria área.
create function app.chave_local(t text) returns text language sql immutable as $$
  select nullif(trim(regexp_replace(lower(translate(coalesce(t,''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '[^a-z0-9]+', ' ', 'g')), '') $$;

create table app.nucleo (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  unique (acampamento_id, id), unique (acampamento_id, nome)
);
create table app.nucleo_area (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null,
  nucleo_id uuid not null,
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  cidade text not null check (app.chave_local(cidade) is not null),
  bairro text,                                  -- nulo = cidade inteira
  foreign key (acampamento_id, nucleo_id) references app.nucleo (acampamento_id, id) on delete cascade
);
create table app.pessoa_nucleo (
  acampamento_id uuid not null, pessoa_id uuid not null, nucleo_id uuid not null,
  primary key (pessoa_id, nucleo_id),
  foreign key (acampamento_id, pessoa_id) references app.pessoa (acampamento_id, id) on delete cascade,
  foreign key (acampamento_id, nucleo_id) references app.nucleo (acampamento_id, id) on delete cascade
);
do $$ declare t text; begin
  foreach t in array array['nucleo','nucleo_area','pessoa_nucleo'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('create policy do_tenant on app.%I to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual())', t);
    execute format('grant select, insert, delete on app.%I to acamp_app', t);
  end loop;
end $$;

-- Sem conta = formulário público. Conta logada sem permissão geral fica restrita (falha fechada).
create function app.ve_todas_fichas() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.conta_atual() is null or exists (
    select 1 from pessoa p join pessoa_perfil pp on pp.pessoa_id = p.id join perfil f on f.id = pp.perfil_id
    where p.conta_id = app.conta_atual() and p.acampamento_id = app.acampamento_atual()
      and f.permissoes && array['*','prefichas.ver','prefichas.editar'])
$$;
create function app.na_minha_area(p_uf text, p_cidade text, p_bairro text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (
    select 1 from pessoa p join pessoa_nucleo pn on pn.pessoa_id = p.id join nucleo_area a on a.nucleo_id = pn.nucleo_id
    where p.conta_id = app.conta_atual() and p.acampamento_id = app.acampamento_atual()
      and a.uf = p_uf and app.chave_local(a.cidade) = app.chave_local(p_cidade)
      and (app.chave_local(a.bairro) is null or app.chave_local(a.bairro) = app.chave_local(p_bairro)))
$$;
create policy area on app.pre_ficha as restrictive to acamp_app
  using ((select app.ve_todas_fichas()) or app.na_minha_area(uf, cidade, dados->>'bairro'));
create policy area on app.pre_ficha_historico as restrictive to acamp_app
  using ((select app.ve_todas_fichas()) or exists (select 1 from app.pre_ficha f where f.id = pre_ficha_id));

-- Posição REAL na fila, mesmo para quem só enxerga parte dela. Devolve só número, sem dados pessoais.
create function app.posicoes() returns table (id bigint, posicao bigint)
language sql stable security definer set search_path = app, pg_temp as $$
  select f.id, row_number() over (partition by f.modalidade order by f.entrada_fila_em, f.id)
  from pre_ficha f where f.acampamento_id = app.acampamento_atual() and f.status in ('aguardando','em_contato')
$$;
revoke all on function app.ve_todas_fichas(), app.na_minha_area(text,text,text), app.posicoes() from public;
grant execute on function app.chave_local(text), app.ve_todas_fichas(), app.na_minha_area(text,text,text), app.posicoes() to acamp_app;

update app.perfil set permissoes = permissoes || 'prefichas.nucleo'::text
  where nome = 'Responsável de núcleo' and not permissoes @> array['prefichas.nucleo'];
