-- Líderes de tribo e travas de separação (parentes, amigos ou líder que conhece o campista).
create table app.tribo_lider (
  acampamento_id uuid not null, edicao_id uuid not null, servo_id uuid primary key, tribo_id uuid not null,
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, servo_id) references app.servo (acampamento_id, id) on delete cascade,
  foreign key (acampamento_id, tribo_id) references app.tribo (acampamento_id, id)
);
create table app.separacao (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null, edicao_id uuid not null,
  ficha_a bigint not null, ficha_b bigint, servo_id uuid,
  check ((ficha_b is null) <> (servo_id is null)), check (ficha_a <> ficha_b),
  unique nulls not distinct (edicao_id, ficha_a, ficha_b, servo_id),
  foreign key (edicao_id, ficha_a) references app.participacao (edicao_id, pre_ficha_id) on delete cascade,
  foreign key (edicao_id, ficha_b) references app.participacao (edicao_id, pre_ficha_id) on delete cascade,
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, servo_id) references app.servo (acampamento_id, id) on delete cascade
);
do $$ declare t text; begin
  foreach t in array array['tribo_lider','separacao'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('create policy do_tenant on app.%I to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual())', t);
    execute format('create policy quem on app.%I as restrictive to acamp_app using ((select app.tem_permissao(array[''*'',''prefichas.ver'',''prefichas.editar''])))', t);
  end loop;
end $$;
grant select, insert, delete on app.tribo_lider, app.separacao to acamp_app;

-- Motivos pelos quais a ficha não pode estar na tribo. Vale para o sorteio e para a troca manual.
create function app.proteger_tribo() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.tribo_id is null or (tg_op = 'UPDATE' and new.tribo_id is not distinct from old.tribo_id) then return new; end if;
  perform 1 from edicao where id = new.edicao_id for update; -- uma troca por vez
  if exists (select 1 from separacao s join participacao o on o.edicao_id = s.edicao_id
        and o.pre_ficha_id = case when s.ficha_a = new.pre_ficha_id then s.ficha_b else s.ficha_a end
      where s.edicao_id = new.edicao_id and new.pre_ficha_id in (s.ficha_a, s.ficha_b) and o.tribo_id = new.tribo_id)
    or exists (select 1 from separacao s join tribo_lider l on l.servo_id = s.servo_id
      where s.edicao_id = new.edicao_id and s.ficha_a = new.pre_ficha_id and l.tribo_id = new.tribo_id) then
    raise exception 'TRAVA: há alguém nesta tribo de quem a pessoa deve ficar separada';
  end if;
  return new;
end $$;
create trigger proteger_tribo before insert or update on app.participacao for each row execute function app.proteger_tribo();
