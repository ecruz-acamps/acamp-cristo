-- Foto da pré-ficha (opcional na inscrição; a equipe também envia e troca) e cabeçalho da ficha impressa.
create table app.foto_pre_ficha (
  acampamento_id uuid not null, pre_ficha_id bigint primary key,
  dados bytea not null check (octet_length(dados) between 1 and 307200),
  atualizada_em timestamptz not null default now(),
  foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete cascade
);
alter table app.foto_pre_ficha enable row level security;
create policy do_tenant on app.foto_pre_ficha to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy area on app.foto_pre_ficha as restrictive to acamp_app using ((select app.ve_todas_fichas()) or exists (select 1 from app.pre_ficha f where f.id = pre_ficha_id));
grant select, insert, delete on app.foto_pre_ficha to acamp_app;
grant update (dados, atualizada_em) on app.foto_pre_ficha to acamp_app;

alter table app.acampamento
  add column impressao_titulo text check (length(impressao_titulo) <= 80),
  add column impressao_subtitulo text check (length(impressao_subtitulo) <= 120),
  add column impressao_direita text check (length(impressao_direita) <= 120);
grant update (impressao_titulo, impressao_subtitulo, impressao_direita) on app.acampamento to acamp_app;

-- A foto da pessoa no Quadrante: a da pré-ficha dela (ligada ou com o mesmo CPF); sem ela, a selfie da ficha online.
create or replace function app.fotos_de(p_pessoa uuid) returns table (pessoa_id uuid, dados bytea, prioridade int, em timestamptz)
language sql stable security definer set search_path = app, pg_temp as $$
  select p.id, x.dados, 1, x.atualizada_em from pessoa p
    join pre_ficha f on f.acampamento_id = p.acampamento_id and (f.id = p.pre_ficha_id
      or regexp_replace(f.dados->>'cpf', '[^0-9]', '', 'g') = nullif(regexp_replace(p.cpf, '[^0-9]', '', 'g'), ''))
    join foto_pre_ficha x on x.pre_ficha_id = f.id
  where p.acampamento_id = app.acampamento_atual() and (p_pessoa is null or p.id = p_pessoa)
  union all
  select p.id, s.dados, 2, f.enviada_em from pessoa p
    join ficha_online f on f.acampamento_id = p.acampamento_id and f.pre_ficha_id = p.pre_ficha_id
    join ficha_selfie s on s.ficha_id = f.id
  where p.acampamento_id = app.acampamento_atual() and (p_pessoa is null or p.id = p_pessoa)
$$;
revoke all on function app.fotos_de(uuid) from public;
create or replace function app.pessoas_com_foto() returns setof uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select distinct x.pessoa_id from app.fotos_de(null) x
  where app.tem_permissao(array['*','quadrante.ver','quadrante.editar']) or app.pessoa_do_meu_setor(x.pessoa_id)
$$;
create or replace function app.foto_pessoa(p_pessoa uuid) returns bytea
language sql stable security definer set search_path = app, pg_temp as $$
  select x.dados from app.fotos_de(p_pessoa) x
  where app.tem_permissao(array['*','quadrante.ver','quadrante.editar']) or app.pessoa_do_meu_setor(p_pessoa)
  order by x.prioridade, x.em desc nulls last limit 1
$$;
