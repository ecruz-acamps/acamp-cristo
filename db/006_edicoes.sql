-- Edições do acampamento, tribos e participações.
create table app.tribo (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  nome text not null check (length(nome) between 1 and 40),
  cor text not null check (cor ~ '^#[0-9a-f]{6}$'),
  unique (acampamento_id, id), unique (acampamento_id, nome)
);
create function app.tribos_padrao(p_acamp uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into tribo (acampamento_id, nome, cor) select p_acamp, t.* from (values ('Azul','#1e5bd6'),('Preto','#222222'),
    ('Amarelo','#f2c200'),('Verde','#2e8b3e'),('Roxo','#7b3fa8'),('Laranja','#ef7d1a'),('Marrom','#7b4a1e')) t
  on conflict do nothing $$;
create function app.ao_criar_acampamento() returns trigger language plpgsql security definer set search_path = app, pg_temp as
  $$ begin perform tribos_padrao(new.id); return null; end $$;
create trigger tribos_padrao after insert on app.acampamento for each row execute function app.ao_criar_acampamento();
select app.tribos_padrao(id) from app.acampamento;
revoke all on function app.tribos_padrao(uuid), app.ao_criar_acampamento() from public;

create table app.edicao (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  modalidade text not null,
  numero int not null check (numero > 0),
  data_inicio date, data_fim date check (data_fim >= data_inicio),
  encerrada_em timestamptz,
  unique (acampamento_id, id), unique (acampamento_id, modalidade, numero),
  foreign key (acampamento_id, modalidade) references app.modalidade on update cascade
);
create table app.participacao (
  acampamento_id uuid not null,
  edicao_id uuid not null,
  pre_ficha_id bigint not null,
  tribo_id uuid,
  primary key (edicao_id, pre_ficha_id),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete cascade,
  foreign key (acampamento_id, tribo_id) references app.tribo (acampamento_id, id)
);
do $$ declare t text; begin
  foreach t in array array['tribo','edicao','participacao'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('create policy do_tenant on app.%I to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual())', t);
  end loop;
end $$;
create policy area on app.participacao as restrictive to acamp_app
  using ((select app.ve_todas_fichas()) or exists (select 1 from app.pre_ficha f where f.id = pre_ficha_id));
grant select on app.tribo to acamp_app;
grant select, insert on app.edicao to acamp_app;
grant update (encerrada_em) on app.edicao to acamp_app;
grant select, insert, delete on app.participacao to acamp_app;
grant update (tribo_id) on app.participacao to acamp_app;
