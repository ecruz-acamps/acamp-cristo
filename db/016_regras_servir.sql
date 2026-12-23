-- Regras para servir: geladeira, líder na edição seguinte, neocampista em pós-encontros e setor repetido.
create function app.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create table app.geladeira (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null, pessoa_id uuid not null,
  ate date not null, motivo text not null check (length(motivo) between 3 and 1000),
  solicitado_por text not null check (length(solicitado_por) between 3 and 150),
  criada_em timestamptz not null default now(), criada_por uuid default app.conta_atual(),
  retirada_em timestamptz,
  foreign key (acampamento_id, pessoa_id) references app.pessoa (acampamento_id, id) on delete cascade
);
-- Autorização para servir apesar da geladeira ou de ter sido líder na edição anterior.
create table app.liberacao (
  acampamento_id uuid not null, edicao_id uuid not null, pessoa_id uuid not null,
  autorizado_por text not null check (length(autorizado_por) between 3 and 150),
  conta_id uuid default app.conta_atual(), em timestamptz not null default now(),
  primary key (edicao_id, pessoa_id),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, pessoa_id) references app.pessoa (acampamento_id, id) on delete cascade
);
-- o motivo é sensível: estas tabelas são só do administrador
do $$ declare t text; begin
  foreach t in array array['geladeira','liberacao'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('create policy do_tenant on app.%I to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual())', t);
    execute format('create policy admin on app.%I as restrictive to acamp_app using ((select app.tem_permissao(array[''*''])))', t);
  end loop;
end $$;
grant select, insert on app.geladeira, app.liberacao to acamp_app;
grant update (retirada_em) on app.geladeira to acamp_app;

create function app.ve_quadrante() returns boolean language sql stable security definer set search_path = app, pg_temp as
  $$ select app.tem_permissao(array['*','quadrante.ver','quadrante.editar','quadrante.setor']) $$;

create function app.geladeira_ate(p_pessoa uuid) returns date language sql stable security definer set search_path = app, pg_temp as $$
  select max(ate) from geladeira where pessoa_id = p_pessoa and acampamento_id = app.acampamento_atual()
    and retirada_em is null and ate >= app.hoje() and app.ve_quadrante()
$$;

-- Por que a pessoa não pode servir nesta edição. "liberavel": o administrador pode autorizar.
create function app.impedimentos(p_pessoa uuid, p_edicao uuid) returns table (texto text, liberavel boolean)
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare p pessoa%rowtype; e edicao%rowtype; v_cpf text; v_ate date; v_nome text; v_lib boolean;
begin
  if not app.ve_quadrante() then return; end if;
  select * into p from pessoa where id = p_pessoa and acampamento_id = app.acampamento_atual();
  select * into e from edicao where id = p_edicao and acampamento_id = app.acampamento_atual();
  if p.id is null or e.id is null then return; end if;
  v_cpf := regexp_replace(coalesce(p.cpf, ''), '[^0-9]', '', 'g');

  -- mesmo cadastro, mesmo CPF ou, sem CPF dos dois lados, mesmo nome
  select x.numero || 'º ' || m.rotulo into v_nome
  from participacao c join pre_ficha f on f.id = c.pre_ficha_id join edicao x on x.id = c.edicao_id
    join modalidade m on m.acampamento_id = x.acampamento_id and m.valor = x.modalidade
    cross join lateral (select regexp_replace(coalesce(f.dados->>'cpf', ''), '[^0-9]', '', 'g') as cpf) d
  where x.acampamento_id = p.acampamento_id and x.encerrada_em is null and (f.id = p.pre_ficha_id
    or case when length(v_cpf) = 11 and length(d.cpf) = 11 then v_cpf = d.cpf
            else app.chave_local(p.nome) = app.chave_local(f.nome_completo) end)
  limit 1;
  if found then
    texto := 'É neocampista do ' || v_nome || ', que ainda não foi encerrado. Se for outra pessoa com o mesmo nome, preencha o CPF no cadastro.';
    liberavel := false; return next;
  end if;

  v_lib := exists (select 1 from liberacao l where l.edicao_id = e.id and l.pessoa_id = p.id);
  if v_lib then return; end if;

  select max(g.ate) into v_ate from geladeira g where g.pessoa_id = p.id and g.retirada_em is null and g.ate >= app.hoje();
  if v_ate is not null then
    texto := 'Está na geladeira até ' || to_char(v_ate, 'DD/MM/YYYY') || '. Consulte o diretor espiritual.';
    liberavel := true; return next;
  end if;

  -- só a edição imediatamente anterior da mesma modalidade, enquanto não for encerrada
  select a.numero || 'º ' || m.rotulo into v_nome from edicao a
    join modalidade m on m.acampamento_id = a.acampamento_id and m.valor = a.modalidade
  where a.acampamento_id = e.acampamento_id and a.modalidade = e.modalidade and a.numero < e.numero
    and a.numero = (select max(numero) from edicao z where z.acampamento_id = e.acampamento_id and z.modalidade = e.modalidade and z.numero < e.numero)
    and a.encerrada_em is null and exists (select 1 from servo s join setor t on t.id = s.setor_id
      where s.edicao_id = a.id and s.pessoa_id = p.id and s.status = 'ATIVO' and t.nome = 'LÍDERES');
  if found then
    texto := 'Foi líder no ' || v_nome || ', que ainda não foi encerrado. Precisa da liberação do padre.';
    liberavel := true; return next;
  end if;
end $$;

create function app.barrar_impedido() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v text;
begin
  if session_user = 'acamp_app' and new.status = 'ATIVO'
     and (tg_op = 'INSERT' or old.status <> 'ATIVO' or new.pessoa_id <> old.pessoa_id) then
    select string_agg(texto, ' ') into v from app.impedimentos(new.pessoa_id, new.edicao_id);
    if v is not null then raise exception 'REGRA: %', v; end if;
  end if;
  return new;
end $$;
create trigger barrar_impedido before insert or update on app.servo for each row execute function app.barrar_impedido();

-- Quantas vezes seguidas, nas edições encerradas mais recentes, a pessoa serviu no mesmo setor.
create function app.setor_seguido() returns table (pessoa_id uuid, setor_id uuid, vezes int)
language sql stable security definer set search_path = app, pg_temp as $$
  with h as (
    select s.pessoa_id, s.setor_id, row_number() over (partition by s.pessoa_id
      order by coalesce(e.data_inicio, e.encerrada_em::date) desc, e.numero desc) as ordem
    from servo s join edicao e on e.id = s.edicao_id
    where s.acampamento_id = app.acampamento_atual() and s.status = 'ATIVO' and e.encerrada_em is not null and app.ve_quadrante()
  ), u as (select pessoa_id, setor_id from h where ordem = 1)
  select u.pessoa_id, u.setor_id,
    (coalesce(min(h.ordem) filter (where h.setor_id <> u.setor_id), count(*) + 1) - 1)::int
  from u join h on h.pessoa_id = u.pessoa_id group by u.pessoa_id, u.setor_id
$$;

revoke all on function app.hoje(), app.ve_quadrante(), app.geladeira_ate(uuid), app.impedimentos(uuid,uuid), app.barrar_impedido(), app.setor_seguido() from public;
grant execute on function app.hoje(), app.geladeira_ate(uuid), app.impedimentos(uuid,uuid), app.setor_seguido() to acamp_app;
