-- 1) Encerrar edição é só do administrador (como no sistema antigo).
create function app.so_admin_encerra() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and old.encerrada_em is null and new.encerrada_em is not null and not app.tem_permissao(array['*']) then
    raise exception 'REGRA: Só o administrador encerra a edição.';
  end if;
  return new;
end $$;
revoke all on function app.so_admin_encerra() from public;
create trigger so_admin_encerra before update of encerrada_em on app.edicao for each row execute function app.so_admin_encerra();

-- 2) Importação de pré-fichas por planilha.
create table app.importacao (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  criada_em timestamptz not null default now(),
  arquivo text not null check (length(arquivo) <= 200),
  conteudo bytea check (length(conteudo) <= 4194304),  -- guardado só entre a conferência e a importação
  aplicada_em timestamptz,
  resumo jsonb not null default '{}',
  pendencias jsonb not null default '[]',
  unique (acampamento_id, id)
);
alter table app.importacao enable row level security;
create policy do_tenant on app.importacao to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy admin on app.importacao as restrictive to acamp_app using ((select app.tem_permissao(array['*'])));
grant select, insert, delete on app.importacao to acamp_app;

alter table app.pre_ficha add column importacao_id uuid references app.importacao on delete set null;
alter table app.edicao add column importacao_id uuid references app.importacao on delete set null;

-- Grava de uma vez o que a conferência montou. Roda como dono para manter a data original da pré-ficha.
create function app.importacao_aplicar(p_lote uuid, p_fichas jsonb, p_resumo jsonb, p_pendencias jsonb) returns int
language plpgsql security definer set search_path = app, pg_temp as $$
declare a uuid := app.acampamento_atual(); f jsonb; e jsonb; v bigint; v_ed edicao%rowtype; v_tribo uuid; n int := 0; v_em timestamptz;
begin
  if not app.tem_permissao(array['*']) then raise exception 'REGRA: Só o administrador importa.'; end if;
  perform 1 from importacao where id = p_lote and acampamento_id = a and aplicada_em is null for update;
  if not found then return -1; end if;
  for f in select * from jsonb_array_elements(p_fichas) loop
    v_em := coalesce((f->>'criado_em')::timestamptz, clock_timestamp());
    insert into pre_ficha (acampamento_id, importacao_id, criado_em, entrada_fila_em, status, modalidade, nome_completo,
        data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos)
      values (a, p_lote, v_em, v_em, f->>'status', f->>'modalidade', f->>'nome_completo', (f->>'data_nascimento')::date,
        f->>'telefone', f->>'email', f->>'cidade', f->>'uf', f->'dados',
        jsonb_build_array('Ficha importada de planilha. O aceite dos termos foi dado no formulário original.'))
      returning id into v;
    insert into pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto) values (a, v, 'observacao', f->>'observacao');
    for e in select * from jsonb_array_elements(f->'edicoes') loop
      select * into v_ed from edicao where acampamento_id = a and modalidade = e->>'modalidade' and numero = (e->>'numero')::int;
      if v_ed.id is null then
        insert into edicao (acampamento_id, modalidade, numero, encerrada_em, importacao_id)
          values (a, e->>'modalidade', (e->>'numero')::int, now(), p_lote) returning * into v_ed;
      end if;
      -- edição aberta não recebe quem "já participou"; a conferência avisa antes
      continue when v_ed.encerrada_em is null;
      v_tribo := null;
      if e->>'tribo' <> '' then
        select id into v_tribo from tribo where acampamento_id = a and lower(nome) = lower(e->>'tribo') limit 1;
        if v_tribo is null then
          insert into tribo (acampamento_id, nome, cor) values (a, e->>'tribo', e->>'cor') returning id into v_tribo;
        end if;
      end if;
      insert into participacao (acampamento_id, edicao_id, pre_ficha_id, tribo_id) values (a, v_ed.id, v, v_tribo) on conflict do nothing;
    end loop;
    n := n + 1;
  end loop;
  update importacao set aplicada_em = now(), conteudo = null, resumo = p_resumo || jsonb_build_object('gravadas', n), pendencias = p_pendencias
    where id = p_lote;
  return n;
end $$;

-- Desfaz um lote. Sem "forçar", recusa se alguma ficha já foi usada no sistema. Devolve quantas impedem, ou -1 se apagou.
create function app.importacao_desfazer(p_lote uuid, p_forcar boolean) returns int
language plpgsql security definer set search_path = app, pg_temp as $$
declare a uuid := app.acampamento_atual(); v int;
begin
  if not app.tem_permissao(array['*']) then raise exception 'REGRA: Só o administrador desfaz a importação.'; end if;
  perform 1 from importacao where id = p_lote and acampamento_id = a for update;
  if not found then return -1; end if;
  select count(*) into v from pre_ficha f where f.importacao_id = p_lote and f.acampamento_id = a and (
    (select count(*) from pre_ficha_historico h where h.pre_ficha_id = f.id) > 2
    or exists (select 1 from pessoa p where p.pre_ficha_id = f.id)
    or exists (select 1 from participacao c join edicao e on e.id = c.edicao_id
                where c.pre_ficha_id = f.id and e.importacao_id is distinct from p_lote and e.encerrada_em is null));
  if v > 0 and not p_forcar then return v; end if;
  delete from pre_ficha where importacao_id = p_lote and acampamento_id = a;
  delete from edicao e where e.importacao_id = p_lote and e.acampamento_id = a
    and not exists (select 1 from participacao c where c.edicao_id = e.id) and not exists (select 1 from servo s where s.edicao_id = e.id);
  delete from importacao where id = p_lote and acampamento_id = a;
  return -1;
end $$;

-- 3) Excluir uma edição criada por engano, com tudo o que só existe dentro dela. As pessoas e as pré-fichas ficam.
create function app.edicao_excluir(p_id uuid) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare a uuid := app.acampamento_atual(); e edicao%rowtype; v_fichas bigint[];
begin
  if not app.tem_permissao(array['*']) then raise exception 'REGRA: Só o administrador exclui a edição.'; end if;
  select * into e from edicao where id = p_id and acampamento_id = a for update;
  if e.id is null then return false; end if;
  select coalesce(array_agg(pre_ficha_id), '{}') into v_fichas from participacao where edicao_id = p_id;
  update edicao set encerrada_em = null where id = p_id; -- edição encerrada não deixa apagar servos
  delete from separacao where edicao_id = p_id;
  delete from tribo_lider where edicao_id = p_id;
  delete from desistencia where edicao_id = p_id;
  delete from liberacao where edicao_id = p_id;
  delete from candidato where edicao_id = p_id;
  delete from ficha_anexo where edicao_id = p_id;
  delete from ficha_online where edicao_id = p_id;
  delete from participacao where edicao_id = p_id;
  delete from servo where edicao_id = p_id;
  delete from equipe_evang where edicao_id = p_id;
  delete from edicao where id = p_id;
  -- quem só estava nela volta à situação de antes
  if e.encerrada_em is null then
    update pre_ficha f set status = 'aguardando' where f.id = any(v_fichas) and f.status = 'confirmado' and not exists (
      select 1 from participacao c join edicao x on x.id = c.edicao_id where c.pre_ficha_id = f.id and x.encerrada_em is null);
  else
    update pre_ficha f set status = 'confirmado' where f.id = any(v_fichas) and f.status = 'participou' and not exists (
      select 1 from participacao c join edicao x on x.id = c.edicao_id where c.pre_ficha_id = f.id and x.encerrada_em is not null);
  end if;
  insert into pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
    select a, id, 'edicao', 'Edição ' || e.numero || ' excluída' from pre_ficha where id = any(v_fichas);
  return true;
end $$;

-- 4) "Nunca serviram" precisa do histórico de todas as missões, inclusive as que a pessoa não abre.
create function app.servicos_de_todos() returns table (pessoa_id uuid, status text, missao text, encerrada boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select s.pessoa_id, s.status, e.numero || 'º ' || m.rotulo, e.encerrada_em is not null
  from servo s join edicao e on e.id = s.edicao_id join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade
  where s.acampamento_id = app.acampamento_atual() and app.tem_permissao(array['*','quadrante.ver','quadrante.editar'])
$$;

revoke all on function app.importacao_aplicar(uuid,jsonb,jsonb,jsonb), app.importacao_desfazer(uuid,boolean), app.edicao_excluir(uuid),
  app.servicos_de_todos() from public;
grant execute on function app.importacao_aplicar(uuid,jsonb,jsonb,jsonb), app.importacao_desfazer(uuid,boolean), app.edicao_excluir(uuid),
  app.servicos_de_todos() to acamp_app;
