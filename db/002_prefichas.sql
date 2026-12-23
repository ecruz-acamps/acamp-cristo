-- Pré-fichas e fila de espera, por acampamento.
alter table app.acampamento add column termos jsonb not null default '[
 "Autorizo o uso dos meus dados pessoais exclusivamente para fins do acampamento, sem exposição pública.",
 "Entendo que há atividades físicas moderadas e que, por segurança, não é permitida a participação de gestantes ou pessoas com restrições médicas graves.",
 "Entendo que entro em uma lista de espera e que a pré-ficha não garante vaga. Quando chegar a minha vez, alguém entrará em contato."
]'::jsonb check (jsonb_typeof(termos) = 'array');

create table app.modalidade (
  acampamento_id uuid not null references app.acampamento on delete cascade,
  valor text not null,
  rotulo text not null,
  regra text not null default 'idade' check (regra in ('idade','senior')),
  idade_min int not null, idade_max int not null check (idade_max >= idade_min),
  ordem int not null default 0,
  ativa boolean not null default true,
  primary key (acampamento_id, valor)
);

create function app.modalidades_padrao() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into modalidade values
    (new.id,'mirim','Mirim','idade',7,13,1,true), (new.id,'fac','FAC','idade',13,18,2,true),
    (new.id,'juvenil','Juvenil','idade',18,30,3,true), (new.id,'senior','Sênior','senior',30,200,4,true);
  return null;
end $$;
create trigger modalidades_padrao after insert on app.acampamento for each row execute function app.modalidades_padrao();
insert into app.modalidade
  select a.id, m.* from app.acampamento a, (values
    ('mirim','Mirim','idade',7,13,1,true), ('fac','FAC','idade',13,18,2,true),
    ('juvenil','Juvenil','idade',18,30,3,true), ('senior','Sênior','senior',30,200,4,true)) m;

create table app.pre_ficha (
  id bigint generated always as identity primary key,
  acampamento_id uuid not null references app.acampamento on delete cascade,
  criado_em timestamptz not null default clock_timestamp(),
  entrada_fila_em timestamptz not null default clock_timestamp(),
  status text not null default 'aguardando' check (status in ('aguardando','em_contato','confirmado','desistiu','participou')),
  recusas_seguidas int not null default 0,
  modalidade text not null,
  nome_completo text not null check (length(nome_completo) between 3 and 150),
  data_nascimento date not null,
  telefone text not null,
  email text not null,
  cidade text not null, uf text not null,
  dados jsonb not null,              -- demais respostas do formulário
  termos_aceitos jsonb not null,     -- texto exato aceito
  unique (acampamento_id, id),
  foreign key (acampamento_id, modalidade) references app.modalidade on update cascade
);
create index on app.pre_ficha (acampamento_id, modalidade, status, entrada_fila_em, id);

create table app.pre_ficha_historico (
  id bigint generated always as identity primary key,
  acampamento_id uuid not null,
  pre_ficha_id bigint not null,
  conta_id uuid default app.conta_atual(),
  em timestamptz not null default clock_timestamp(),
  tipo text not null check (tipo in ('inscricao','status','observacao','recusa','fim_da_fila')),
  texto text,
  foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete cascade
);
create index on app.pre_ficha_historico (pre_ficha_id, em);

-- Ordem da fila: a aplicação não escolhe datas nem adianta ninguém.
-- (O dono do banco pode informar datas na inserção: usado para importar a fila antiga.)
create function app.proteger_fila() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if current_user = 'acamp_app' then
      new.criado_em := clock_timestamp(); new.entrada_fila_em := new.criado_em;
      new.status := 'aguardando'; new.recusas_seguidas := 0;
    end if;
  else
    if new.criado_em <> old.criado_em or new.acampamento_id <> old.acampamento_id then
      raise exception 'A data de inscrição não pode ser alterada';
    end if;
    if new.entrada_fila_em < old.entrada_fila_em then
      raise exception 'A posição na fila só pode ir para o fim';
    end if;
  end if;
  return new;
end $$;
create trigger proteger_fila before insert or update on app.pre_ficha for each row execute function app.proteger_fila();

create function app.registrar_inscricao() returns trigger language plpgsql as $$
begin
  insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo) values (new.acampamento_id, new.id, 'inscricao');
  return null;
end $$;
create trigger registrar_inscricao after insert on app.pre_ficha for each row execute function app.registrar_inscricao();

-- security_invoker: sem isto a view ignoraria o RLS.
create view app.fila with (security_invoker = true) as
  select row_number() over (partition by acampamento_id, modalidade order by entrada_fila_em, id) as posicao, *
  from app.pre_ficha where status in ('aguardando','em_contato');

alter table app.modalidade enable row level security;
alter table app.pre_ficha enable row level security;
alter table app.pre_ficha_historico enable row level security;
create policy do_tenant on app.modalidade to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.pre_ficha to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.pre_ficha_historico to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());

grant select on app.modalidade, app.fila to acamp_app;
grant select, insert on app.pre_ficha, app.pre_ficha_historico to acamp_app;
grant update (status, recusas_seguidas, entrada_fila_em) on app.pre_ficha to acamp_app;

-- Formulário público: só nome do acampamento a partir do endereço.
create function app.publico(p_slug text) returns table (id uuid, nome text)
language sql security definer set search_path = app, pg_temp as
  $$ select id, nome from acampamento where slug = p_slug $$;

-- Limite de envios por origem (anti-robô).
create table app.envio_publico (chave text not null, em timestamptz not null default now());
create index on app.envio_publico (chave, em);
create function app.permitir_envio(p_chave text, p_max int) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_chave));
  delete from envio_publico where chave = p_chave and em < now() - interval '1 hour';
  if (select count(*) from envio_publico where chave = p_chave) >= p_max then return false; end if;
  insert into envio_publico (chave) values (p_chave);
  return true;
end $$;
revoke all on function app.publico(text), app.permitir_envio(text, int), app.modalidades_padrao() from public;
grant execute on function app.publico(text), app.permitir_envio(text, int) to acamp_app;
