-- 1) Quem não é administrador geral e tem missões marcadas só enxerga essas. Sem nenhuma marcada, vê todas.
create table app.pessoa_edicao (
  acampamento_id uuid not null, pessoa_id uuid not null, edicao_id uuid not null,
  primary key (pessoa_id, edicao_id),
  foreign key (acampamento_id, pessoa_id) references app.pessoa (acampamento_id, id) on delete cascade,
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id) on delete cascade
);
create function app.edicoes_ocultas() returns uuid[] language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(array_agg(e.id), '{}') from edicao e
  where e.acampamento_id = app.acampamento_atual() and not app.tem_permissao(array['*'])
    and exists (select 1 from pessoa_edicao v join pessoa p on p.id = v.pessoa_id
      where p.conta_id = app.conta_atual() and p.acampamento_id = e.acampamento_id)
    and not exists (select 1 from pessoa_edicao v join pessoa p on p.id = v.pessoa_id
      where p.conta_id = app.conta_atual() and p.acampamento_id = e.acampamento_id and v.edicao_id = e.id)
$$;
revoke all on function app.edicoes_ocultas() from public;
grant execute on function app.edicoes_ocultas() to acamp_app;

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables i using (table_schema, table_name)
    where c.table_schema = 'app' and c.column_name = 'edicao_id' and i.table_type = 'BASE TABLE' and c.table_name <> 'pessoa_edicao' loop
    execute format('create policy missao on app.%I as restrictive to acamp_app using (edicao_id <> all (coalesce((select app.edicoes_ocultas()), ''{}'')))', t);
  end loop;
end $$;
create policy missao on app.edicao as restrictive to acamp_app using (id <> all (coalesce((select app.edicoes_ocultas()), '{}')));

alter table app.pessoa_edicao enable row level security;
create policy do_tenant on app.pessoa_edicao to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy incluir on app.pessoa_edicao as restrictive for insert to acamp_app with check ((select app.tem_permissao(array['*'])));
create policy apagar on app.pessoa_edicao as restrictive for delete to acamp_app using ((select app.tem_permissao(array['*'])));
grant select, insert, delete on app.pessoa_edicao to acamp_app;

-- a ficha não pode entrar em duas missões abertas, mesmo que uma delas esteja oculta para quem está incluindo
create function app.em_edicao_aberta(p_ficha bigint) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from participacao p join edicao e on e.id = p.edicao_id
    where p.pre_ficha_id = p_ficha and p.acampamento_id = app.acampamento_atual() and e.encerrada_em is null)
$$;
revoke all on function app.em_edicao_aberta(bigint) from public;
grant execute on function app.em_edicao_aberta(bigint) to acamp_app;

-- 2) Reabrir missão é só do administrador geral.
create function app.so_admin_reabre() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and old.encerrada_em is not null and new.encerrada_em is null and not app.tem_permissao(array['*']) then
    raise exception 'REGRA: Só o administrador geral reabre a missão.';
  end if;
  return new;
end $$;
revoke all on function app.so_admin_reabre() from public;
create trigger so_admin_reabre before update of encerrada_em on app.edicao for each row execute function app.so_admin_reabre();

-- 3) Saiu da missão (desistiu ou foi retirado): o cartão da ficha online volta a "não preenchida",
--    com a mesma contra-senha e sem nada da pessoa anterior.
create function app.liberar_cartao() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from ficha_selfie s using ficha_online f where s.ficha_id = f.id and f.edicao_id = old.edicao_id and f.pre_ficha_id = old.pre_ficha_id;
  update ficha_online set status = 'DISPONIVEL', dados = null, termos_aceitos = null, enviada_em = null, motivo_devolucao = null,
    aprovada_em = null, aprovada_por = null, pre_ficha_id = null
    where edicao_id = old.edicao_id and pre_ficha_id = old.pre_ficha_id and acampamento_id = old.acampamento_id;
  return old;
end $$;
revoke all on function app.liberar_cartao() from public;
create trigger liberar_cartao after delete on app.participacao for each row execute function app.liberar_cartao();

-- quem tem missões marcadas e cria uma nova passa a enxergá-la
create function app.liberar_para_quem_criou() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into pessoa_edicao (acampamento_id, pessoa_id, edicao_id)
    select new.acampamento_id, p.id, new.id from pessoa p where p.acampamento_id = new.acampamento_id and p.conta_id = app.conta_atual()
      and exists (select 1 from pessoa_edicao v where v.pessoa_id = p.id);
  return new;
end $$;
revoke all on function app.liberar_para_quem_criou() from public;
create trigger liberar_para_quem_criou after insert on app.edicao for each row execute function app.liberar_para_quem_criou();

-- o histórico da pessoa continua completo, mesmo para quem só abre algumas missões
create function app.historico_pessoa(p_pessoa uuid) returns table (edicao_id uuid, numero int, rotulo text, setor text, funcao text, status text)
language sql stable security definer set search_path = app, pg_temp as $$
  select e.id, e.numero, m.rotulo, t.nome, s.funcao, s.status from servo s join edicao e on e.id = s.edicao_id
    join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade join setor t on t.id = s.setor_id
  where s.pessoa_id = p_pessoa and s.acampamento_id = app.acampamento_atual()
    and app.tem_permissao(array['*','quadrante.ver','quadrante.editar'])
$$;
revoke all on function app.historico_pessoa(uuid) from public;
grant execute on function app.historico_pessoa(uuid) to acamp_app;

create function app.missoes_de(p_pessoa uuid) returns int language sql stable security definer set search_path = app, pg_temp as $$
  select count(*)::int from servo where pessoa_id = p_pessoa and acampamento_id = app.acampamento_atual()
$$;
revoke all on function app.missoes_de(uuid) from public;
grant execute on function app.missoes_de(uuid) to acamp_app;
