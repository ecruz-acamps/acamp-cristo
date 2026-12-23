-- Evangelização: equipes de servos, casas dos neocampistas e cidades vizinhas.
alter table app.edicao add column evang_fechada boolean not null default false;
grant update (evang_fechada) on app.edicao to acamp_app;

create table app.equipe_evang (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null, edicao_id uuid not null,
  nome text not null, manual boolean not null default false,
  criada_em timestamptz not null default clock_timestamp(),
  unique (acampamento_id, id),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id)
);
create table app.cidade (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 80),
  apelidos text[] not null default '{}', vizinhas uuid[] not null default '{}',
  unique (acampamento_id, nome)
);
do $$ declare t text; begin
  foreach t in array array['equipe_evang','cidade'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('create policy do_tenant on app.%I to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual())', t);
    execute format('create policy ver on app.%I as restrictive for select to acamp_app using ((select app.tem_permissao(array[''*'',''quadrante.ver'',''quadrante.editar''])))', t);
    execute format('create policy incluir on app.%I as restrictive for insert to acamp_app with check ((select app.tem_permissao(array[''*'',''quadrante.editar''])))', t);
    execute format('create policy alterar on app.%I as restrictive for update to acamp_app using ((select app.tem_permissao(array[''*'',''quadrante.editar''])))', t);
    execute format('create policy apagar on app.%I as restrictive for delete to acamp_app using ((select app.tem_permissao(array[''*'',''quadrante.editar''])))', t);
    execute format('grant select, insert, update, delete on app.%I to acamp_app', t);
  end loop;
end $$;

alter table app.servo add column tem_carro boolean not null default false,
  add column equipe_id uuid references app.equipe_evang on delete set null;
grant update (tem_carro, equipe_id) on app.servo to acamp_app;
alter table app.participacao add column equipe_id uuid references app.equipe_evang on delete set null,
  add column casa_fixada boolean not null default false;

-- Endereços dos neocampistas, só para quem monta o quadrante (sem abrir o resto da pré-ficha).
create function app.evang_casas(p_edicao uuid)
returns table (id bigint, numero int, nome text, endereco text, bairro text, cidade text, telefone text, pago boolean, equipe_id uuid, fixada boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select f.id, p.numero, f.nome_completo,
    nullif(concat_ws(', ', nullif(f.dados->>'logradouro', ''), nullif(f.dados->>'numero', ''), nullif(f.dados->>'complemento', '')), ''),
    f.dados->>'bairro', f.cidade, f.telefone, coalesce(p.pago, false), p.equipe_id, p.casa_fixada
  from participacao p join pre_ficha f on f.id = p.pre_ficha_id
  where p.edicao_id = p_edicao and p.acampamento_id = app.acampamento_atual()
    and (select app.tem_permissao(array['*','quadrante.ver','quadrante.editar']))
  order by p.numero nulls last, f.nome_completo
$$;
create function app.evang_casa(p_edicao uuid, p_ficha bigint, p_equipe uuid, p_fixada boolean) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not app.tem_permissao(array['*','quadrante.editar']) then return false; end if;
  if not exists (select 1 from edicao where id = p_edicao and acampamento_id = app.acampamento_atual()
    and encerrada_em is null and not evang_fechada) then return false; end if;
  if p_equipe is not null and not exists (select 1 from equipe_evang where id = p_equipe and edicao_id = p_edicao
    and acampamento_id = app.acampamento_atual()) then return false; end if;
  update participacao set equipe_id = p_equipe, casa_fixada = p_fixada and p_equipe is not null
    where edicao_id = p_edicao and pre_ficha_id = p_ficha and acampamento_id = app.acampamento_atual();
  return found;
end $$;
revoke all on function app.evang_casas(uuid), app.evang_casa(uuid,bigint,uuid,boolean) from public;
grant execute on function app.evang_casas(uuid), app.evang_casa(uuid,bigint,uuid,boolean) to acamp_app;

-- Correção: a aprovação da ficha online não levava número e complemento do endereço para a pré-ficha.
create function app.ficha_endereco() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update pre_ficha set cidade = coalesce(nullif(new.dados->>'cidade', ''), cidade),
    dados = dados || jsonb_strip_nulls(jsonb_build_object('logradouro', nullif(new.dados->>'endereco', ''),
      'numero', nullif(new.dados->>'numero_endereco', ''), 'complemento', nullif(new.dados->>'complemento', ''),
      'bairro', nullif(new.dados->>'bairro', '')))
    where id = new.pre_ficha_id and acampamento_id = new.acampamento_id;
  return null;
end $$;
create trigger endereco after update of status on app.ficha_online for each row
  when (new.status = 'APROVADA' and old.status <> 'APROVADA') execute function app.ficha_endereco();
update app.pre_ficha p set dados = p.dados || jsonb_strip_nulls(jsonb_build_object('numero', nullif(f.dados->>'numero_endereco', ''),
    'complemento', nullif(f.dados->>'complemento', '')))
  from app.ficha_online f where f.pre_ficha_id = p.id and f.status = 'APROVADA';
