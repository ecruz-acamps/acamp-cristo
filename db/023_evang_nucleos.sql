-- Ocultar pessoas dos Excels do quadrante e liberar as fichas preenchidas para a Evangelização.
alter table app.pessoa add column if not exists ocultar_export boolean not null default false;
alter table app.edicao add column fichas_evang_liberadas_em timestamptz;
grant update (fichas_evang_liberadas_em) on app.edicao to acamp_app;

-- Só as fichas preenchidas (nunca o comprovante), para quem monta o quadrante, e só depois da liberação.
create function app.evang_anexos(p_edicao uuid) returns table (id uuid, nome text, numero int, tribo text)
language sql stable security definer set search_path = app, pg_temp as $$
  select a.id, a.nome, p.numero, t.nome from edicao e
    join participacao p on p.edicao_id = e.id join ficha_anexo a on a.edicao_id = e.id and a.pre_ficha_id = p.pre_ficha_id and a.especie = 'ficha'
    left join tribo t on t.id = p.tribo_id
  where e.id = p_edicao and e.acampamento_id = app.acampamento_atual() and e.fichas_evang_liberadas_em is not null
    and (select app.tem_permissao(array['*','quadrante.ver','quadrante.editar']))
  order by t.nome nulls last, p.numero, a.em
$$;
create function app.evang_anexo(p_edicao uuid, p_anexo uuid) returns bytea
language sql stable security definer set search_path = app, pg_temp as $$
  select a.dados from ficha_anexo a join app.evang_anexos(p_edicao) x on x.id = a.id where a.id = p_anexo
$$;
revoke all on function app.evang_anexos(uuid), app.evang_anexo(uuid,uuid) from public;
grant execute on function app.evang_anexos(uuid), app.evang_anexo(uuid,uuid) to acamp_app;
