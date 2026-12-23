-- Servos e setores. Quem só tem "quadrante.setor" vê e marca apenas o próprio setor, enquanto a edição está aberta.
alter table app.pessoa
  add column celular text, add column cidade text, add column sexo text check (sexo in ('masculino','feminino')),
  add column camiseta text check (camiseta in ('PP','P','M','G','GG','X1','X2','X3','XG','X4')),
  add column pre_ficha_id bigint,
  add foreign key (acampamento_id, pre_ficha_id) references app.pre_ficha (acampamento_id, id) on delete set null (pre_ficha_id);
create unique index pessoa_ficha_uk on app.pessoa (acampamento_id, pre_ficha_id);

create table app.setor (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null references app.acampamento on delete cascade,
  nome text not null, ordem int not null default 100,
  unique (acampamento_id, id), unique (acampamento_id, nome)
);
create table app.servo (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null,
  edicao_id uuid not null, pessoa_id uuid not null, setor_id uuid not null,
  funcao text not null default 'INTEGRANTE' check (funcao in ('COORDENADOR','AUXILIAR','APOIO','INTEGRANTE')),
  status text not null default 'ATIVO' check (status in ('ATIVO','RECUSOU','DESISTIU')),
  confirmado boolean not null default false,
  motivo text,
  unique (edicao_id, pessoa_id),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id),
  foreign key (acampamento_id, pessoa_id) references app.pessoa (acampamento_id, id),
  foreign key (acampamento_id, setor_id) references app.setor (acampamento_id, id)
);

create function app.setores_padrao(p_acamp uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into setor (acampamento_id, nome, ordem) select p_acamp, n, i from unnest(array['DIRETOR ESPIRITUAL','CONDUÇÃO/PREGADOR',
    'COORDENADORES DA MISSÃO','SECRETARIA','ANIMAÇÃO','TEATRO','MÚSICA','CAPELA','COZINHA','MANUTENÇÃO','TROPA DE ELITE',
    'CANTINHO MARIANO','FARMÁCIA','LIGAÇÃO','LÍDERES','EVANGELIZAÇÃO']) with ordinality t(n, i) on conflict do nothing $$;
create or replace function app.ao_criar_acampamento() returns trigger language plpgsql security definer set search_path = app, pg_temp as
  $$ begin perform tribos_padrao(new.id); perform setores_padrao(new.id); return null; end $$;
select app.setores_padrao(id) from app.acampamento;

create function app.tem_permissao(p text[]) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from pessoa pe join pessoa_perfil pp on pp.pessoa_id = pe.id join perfil f on f.id = pp.perfil_id
    where pe.conta_id = app.conta_atual() and pe.acampamento_id = app.acampamento_atual() and f.permissoes && p)
$$;
create function app.meu_setor(p_edicao uuid, p_setor uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.tem_permissao(array['quadrante.setor']) and exists (
    select 1 from servo s join pessoa pe on pe.id = s.pessoa_id join edicao e on e.id = s.edicao_id
    where pe.conta_id = app.conta_atual() and s.acampamento_id = app.acampamento_atual() and s.edicao_id = p_edicao
      and s.setor_id = p_setor and s.funcao in ('COORDENADOR','AUXILIAR') and s.status = 'ATIVO' and e.encerrada_em is null)
$$;
create function app.pessoa_do_meu_setor(p_pessoa uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from servo s where s.pessoa_id = p_pessoa and s.acampamento_id = app.acampamento_atual()
    and app.meu_setor(s.edicao_id, s.setor_id))
$$;

alter table app.setor enable row level security;
alter table app.servo enable row level security;
create policy do_tenant on app.setor to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy do_tenant on app.servo to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy ver on app.servo as restrictive for select to acamp_app
  using ((select app.tem_permissao(array['*','quadrante.ver','quadrante.editar'])) or app.meu_setor(edicao_id, setor_id));
create policy incluir on app.servo as restrictive for insert to acamp_app
  with check ((select app.tem_permissao(array['*','quadrante.editar'])));
create policy apagar on app.servo as restrictive for delete to acamp_app
  using ((select app.tem_permissao(array['*','quadrante.editar'])));
create policy alterar on app.servo as restrictive for update to acamp_app
  using ((select app.tem_permissao(array['*','quadrante.editar'])) or app.meu_setor(edicao_id, setor_id));
-- dados pessoais: o coordenador de setor só enxerga quem está no setor dele
create policy ver_pessoa on app.pessoa as restrictive for select to acamp_app using (
  conta_id = app.conta_atual()
  or (select app.tem_permissao(array['*','quadrante.ver','quadrante.editar','usuarios.gerenciar','nucleos.editar']))
  or app.pessoa_do_meu_setor(id));

create function app.proteger_servo() returns trigger language plpgsql as $$
begin
  if exists (select 1 from app.edicao e where e.id = coalesce(new.edicao_id, old.edicao_id) and e.encerrada_em is not null) then
    raise exception 'Edição encerrada';
  end if;
  if tg_op = 'UPDATE' and current_user = 'acamp_app' and not app.tem_permissao(array['*','quadrante.editar'])
     and (new.setor_id, new.funcao, new.pessoa_id, new.edicao_id) is distinct from (old.setor_id, old.funcao, old.pessoa_id, old.edicao_id) then
    raise exception 'Coordenador não altera setor nem função';
  end if;
  return coalesce(new, old);
end $$;
create trigger proteger_servo before insert or update or delete on app.servo for each row execute function app.proteger_servo();

revoke all on function app.setores_padrao(uuid), app.tem_permissao(text[]), app.meu_setor(uuid,uuid), app.pessoa_do_meu_setor(uuid) from public;
grant execute on function app.tem_permissao(text[]), app.meu_setor(uuid,uuid), app.pessoa_do_meu_setor(uuid) to acamp_app;
grant select on app.setor to acamp_app;
grant select, insert, delete on app.servo to acamp_app;
grant update (setor_id, funcao, status, confirmado, motivo) on app.servo to acamp_app;

update app.perfil set permissoes = array_replace(permissoes, 'quadrante.ver', 'quadrante.setor') where nome = 'Coordenador de setor';
update app.perfil set permissoes = permissoes || 'quadrante.editar'::text where nome = 'Secretaria' and not permissoes @> array['quadrante.editar'];

create function app.definir_camiseta(p_servo uuid, p_edicao uuid, p_camiseta text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_pessoa uuid;
begin
  select s.pessoa_id into v_pessoa from servo s join edicao e on e.id = s.edicao_id
  where s.id = p_servo and s.edicao_id = p_edicao and s.acampamento_id = app.acampamento_atual() and e.encerrada_em is null
    and (app.tem_permissao(array['*','quadrante.editar']) or app.meu_setor(s.edicao_id, s.setor_id));
  if v_pessoa is null then return false; end if;
  update pessoa set camiseta = p_camiseta where id = v_pessoa;
  return true;
end $$;
revoke all on function app.definir_camiseta(uuid,uuid,text) from public;
grant execute on function app.definir_camiseta(uuid,uuid,text) to acamp_app;
