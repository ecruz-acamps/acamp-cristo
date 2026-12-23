-- Ordem escolhida pelas setas dentro do setor.
alter table app.servo add column if not exists ordem int;
grant update (ordem) on app.servo to acamp_app;

-- Foto do servo: a selfie da ficha online que deu origem ao cadastro. Só a imagem sai daqui;
-- os demais dados da ficha continuam restritos a quem cuida de pré-fichas.
create or replace function app.pessoas_com_foto() returns setof uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select distinct p.id from pessoa p
    join ficha_online f on f.acampamento_id = p.acampamento_id and f.pre_ficha_id = p.pre_ficha_id
    join ficha_selfie s on s.ficha_id = f.id
  where p.acampamento_id = app.acampamento_atual()
    and (app.tem_permissao(array['*','quadrante.ver','quadrante.editar']) or app.pessoa_do_meu_setor(p.id))
$$;
create or replace function app.foto_pessoa(p_pessoa uuid) returns bytea
language sql stable security definer set search_path = app, pg_temp as $$
  select s.dados from pessoa p
    join ficha_online f on f.acampamento_id = p.acampamento_id and f.pre_ficha_id = p.pre_ficha_id
    join ficha_selfie s on s.ficha_id = f.id
  where p.id = p_pessoa and p.acampamento_id = app.acampamento_atual()
    and (app.tem_permissao(array['*','quadrante.ver','quadrante.editar']) or app.pessoa_do_meu_setor(p.id))
  order by f.enviada_em desc nulls last limit 1
$$;
revoke all on function app.pessoas_com_foto(), app.foto_pessoa(uuid) from public;
grant execute on function app.pessoas_com_foto(), app.foto_pessoa(uuid) to acamp_app;
