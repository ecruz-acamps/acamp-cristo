-- Casais (inscrição e conferência do cônjuge) e preferência de quem tem o cônjuge já campista.
alter table app.acampamento
  add column casais_exige_campista boolean not null default true,
  add column casais_exige_senior boolean not null default true,
  add column casais_exige_certidao boolean not null default true,
  add column preferencia_edicoes int not null default 2 check (preferencia_edicoes between 0 and 10);
grant update (casais_exige_campista, casais_exige_senior, casais_exige_certidao, preferencia_edicoes) on app.acampamento to acamp_app;

alter table app.pre_ficha add column conjuge_id bigint check (conjuge_id <> id);
alter table app.pre_ficha add foreign key (acampamento_id, conjuge_id) references app.pre_ficha (acampamento_id, id) on delete set null (conjuge_id);
create index on app.pre_ficha (conjuge_id) where conjuge_id is not null;
grant update (conjuge_id) on app.pre_ficha to acamp_app;

create table app.certidao (
  acampamento_id uuid not null, pre_ficha_id bigint primary key,
  tipo text not null check (tipo in ('application/pdf','image/jpeg','image/png')),
  conteudo bytea not null check (octet_length(conteudo) between 1 and 4194304),
  enviada_em timestamptz not null default now(),
  foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete cascade
);
create table app.preferencia (
  id bigint generated always as identity primary key,
  acampamento_id uuid not null, pre_ficha_id bigint not null,
  modalidade text not null, numero int not null check (numero > 0), edicoes int not null check (edicoes between 1 and 10),
  origem text not null check (origem in ('automatica','manual')),
  conjuge_ficha_id bigint, conjuge_nome text check (length(conjuge_nome) <= 150), observacao text check (length(observacao) <= 1000),
  criada_em timestamptz not null default now(), revogada_em timestamptz, motivo_revogacao text,
  foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete cascade
);
create unique index on app.preferencia (pre_ficha_id, modalidade, numero) where revogada_em is null;

do $$ declare t text; begin
  foreach t in array array['certidao','preferencia'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('create policy do_tenant on app.%I to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual())', t);
    execute format('create policy area on app.%I as restrictive to acamp_app using ((select app.ve_todas_fichas()) or exists (select 1 from app.pre_ficha f where f.id = pre_ficha_id))', t);
  end loop;
end $$;
grant select, insert, delete on app.certidao to acamp_app;
grant select, insert, update (revogada_em, motivo_revogacao) on app.preferencia to acamp_app;

-- já fez acampamento? (pelo CPF) Com "só Sênior", conta apenas quem participou de um Sênior.
create function app.ja_fez(p_cpf text, p_so_senior boolean) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select length(p_cpf) = 11 and (
    exists (select 1 from pre_ficha f join participacao p on p.pre_ficha_id = f.id join edicao e on e.id = p.edicao_id
      join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade
      where f.acampamento_id = app.acampamento_atual() and regexp_replace(coalesce(f.dados->>'cpf',''), '[^0-9]', '', 'g') = p_cpf
        and e.encerrada_em is not null and (not p_so_senior or m.regra = 'senior'))
    or (not p_so_senior and exists (select 1 from pessoa x join servo s on s.pessoa_id = x.id
      where x.acampamento_id = app.acampamento_atual() and regexp_replace(coalesce(x.cpf,''), '[^0-9]', '', 'g') = p_cpf)))
$$;

-- Vale enquanto não foi revogada, a pessoa não fez uma das edições cobertas e elas não passaram todas.
create function app.preferencia_ativa(p_ficha bigint) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select 'cônjuge fez o ' || pr.numero || 'º ' || m.rotulo || ', vale até o ' || (pr.numero + pr.edicoes) || 'º'
  from preferencia pr join modalidade m on m.acampamento_id = pr.acampamento_id and m.valor = pr.modalidade
    join acampamento a on a.id = pr.acampamento_id and a.preferencia_edicoes > 0
  where pr.pre_ficha_id = p_ficha and pr.acampamento_id = app.acampamento_atual() and pr.revogada_em is null
    and not exists (select 1 from participacao p join edicao e on e.id = p.edicao_id where p.pre_ficha_id = p_ficha
      and e.modalidade = pr.modalidade and e.numero between pr.numero + 1 and pr.numero + pr.edicoes)
    and coalesce((select max(e.numero) from edicao e where e.acampamento_id = pr.acampamento_id and e.modalidade = pr.modalidade), 0) < pr.numero + pr.edicoes
  order by pr.numero + pr.edicoes desc limit 1
$$;

create function app.dar_preferencia(p_beneficiada bigint, p_quem_fez bigint, p_edicao uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v record;
begin
  select f.acampamento_id, f.status, a.preferencia_edicoes as vale, e.modalidade, e.numero, q.nome_completo as conjuge into v
    from pre_ficha f join acampamento a on a.id = f.acampamento_id
      join edicao e on e.id = p_edicao and e.acampamento_id = f.acampamento_id
      join pre_ficha q on q.id = p_quem_fez and q.acampamento_id = f.acampamento_id
    where f.id = p_beneficiada;
  if not found or v.vale = 0 or v.status = 'participou' then return; end if;
  if (select coalesce(max(numero), 0) from edicao where acampamento_id = v.acampamento_id and modalidade = v.modalidade) >= v.numero + v.vale then return; end if;
  insert into preferencia (acampamento_id, pre_ficha_id, modalidade, numero, edicoes, origem, conjuge_ficha_id, conjuge_nome)
    values (v.acampamento_id, p_beneficiada, v.modalidade, v.numero, v.vale, 'automatica', p_quem_fez, v.conjuge) on conflict do nothing;
  if found then
    insert into pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
      values (v.acampamento_id, p_beneficiada, 'preferencia', 'Preferência automática: cônjuge ' || v.conjuge || ' no ' || v.numero || 'º');
  end if;
end $$;

create function app.preferencia_por_participacao() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_conjuge bigint;
begin
  if tg_op = 'INSERT' then
    select conjuge_id into v_conjuge from pre_ficha where id = new.pre_ficha_id;
    if v_conjuge is not null then perform app.dar_preferencia(v_conjuge, new.pre_ficha_id, new.edicao_id); end if;
  else
    update preferencia pr set revogada_em = now(), motivo_revogacao = 'o cônjuge saiu da edição'
      from edicao e where e.id = old.edicao_id and pr.acampamento_id = old.acampamento_id and pr.conjuge_ficha_id = old.pre_ficha_id
        and pr.origem = 'automatica' and pr.revogada_em is null and pr.modalidade = e.modalidade and pr.numero = e.numero;
  end if;
  return null;
end $$;
create trigger preferencia_conjuge after insert or delete on app.participacao for each row execute function app.preferencia_por_participacao();

-- ao ligar cônjuges, quem já tem acampamento no prazo dá preferência ao outro; ao desligar, a automática cai
create function app.preferencia_por_vinculo() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_edicao uuid;
begin
  if old.conjuge_id is not null and old.conjuge_id is distinct from new.conjuge_id then
    update preferencia set revogada_em = now(), motivo_revogacao = 'vínculo de cônjuge desfeito'
      where pre_ficha_id = new.id and conjuge_ficha_id = old.conjuge_id and origem = 'automatica' and revogada_em is null;
  end if;
  if new.conjuge_id is not null and new.conjuge_id is distinct from old.conjuge_id then
    select e.id into v_edicao from participacao p join edicao e on e.id = p.edicao_id
      where p.pre_ficha_id = new.conjuge_id order by e.data_inicio desc nulls last, e.numero desc limit 1;
    if v_edicao is not null then perform app.dar_preferencia(new.id, new.conjuge_id, v_edicao); end if;
  end if;
  return null;
end $$;
create trigger preferencia_vinculo after update of conjuge_id on app.pre_ficha for each row execute function app.preferencia_por_vinculo();

revoke all on function app.ja_fez(text, boolean), app.preferencia_ativa(bigint), app.dar_preferencia(bigint, bigint, uuid),
  app.preferencia_por_participacao(), app.preferencia_por_vinculo() from public;
grant execute on function app.ja_fez(text, boolean), app.preferencia_ativa(bigint) to acamp_app;

-- a modalidade Casais passa a vir pronta, como no sistema antigo
create or replace function app.modalidades_padrao() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into modalidade values
    (new.id,'mirim','Mirim','idade',7,13,1,true), (new.id,'fac','FAC','idade',13,18,2,true),
    (new.id,'juvenil','Juvenil','idade',18,30,3,true), (new.id,'senior','Sênior','senior',30,200,4,true),
    (new.id,'casais','Casais','casais',18,200,5,true);
  return null;
end $$;
insert into app.modalidade select a.id, 'casais','Casais','casais',18,200,5,true from app.acampamento a
  where not exists (select 1 from app.modalidade m where m.acampamento_id = a.id and (m.valor = 'casais' or m.regra = 'casais'));
