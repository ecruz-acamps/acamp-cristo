-- Cerco de Jericó: uma hora de adoração por servo, com inscrição por link secreto de cada edição.
alter table app.edicao
  add column cerco_codigo text unique,
  add column cerco_aberto boolean not null default false,
  add column cerco_max int not null default 15 check (cerco_max between 1 and 500);
alter table app.servo
  add column cerco_hora smallint check (cerco_hora between 0 and 23),
  add column cerco_em timestamptz;
grant update (cerco_codigo, cerco_aberto, cerco_max) on app.edicao to acamp_app;
grant update (cerco_hora, cerco_em) on app.servo to acamp_app;

create or replace function app.proteger_servo() returns trigger language plpgsql as $$
begin
  if exists (select 1 from app.edicao e where e.id = coalesce(new.edicao_id, old.edicao_id) and e.encerrada_em is not null) then
    raise exception 'Edição encerrada';
  end if;
  if tg_op = 'UPDATE' and current_user = 'acamp_app' and not app.tem_permissao(array['*','quadrante.editar'])
     and (to_jsonb(new) - '{status,confirmado,motivo}'::text[]) is distinct from (to_jsonb(old) - '{status,confirmado,motivo}'::text[]) then
    raise exception 'Coordenador não altera setor, função, formação nem Cerco';
  end if;
  return coalesce(new, old);
end $$;

-- Página pública: quem tem o link vê os nomes dos servos ativos, o setor, a hora e nada mais.
create function app.cerco_ver(p_slug text, p_codigo text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('acampamento', a.nome, 'edicao', e.numero || 'º ' || m.rotulo, 'aberto', e.cerco_aberto, 'max', e.cerco_max,
    'servos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', p.nome, 'setor', t.nome, 'hora', s.cerco_hora) order by p.nome)
      from servo s join pessoa p on p.id = s.pessoa_id join setor t on t.id = s.setor_id
      where s.edicao_id = e.id and s.status = 'ATIVO'), '[]'::jsonb))
  from edicao e join acampamento a on a.id = e.acampamento_id
    join modalidade m on m.acampamento_id = e.acampamento_id and m.valor = e.modalidade
  where a.slug = p_slug and e.cerco_codigo = p_codigo and e.encerrada_em is null
$$;
create function app.cerco_inscrever(p_slug text, p_codigo text, p_servo uuid, p_hora int) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare v edicao%rowtype;
begin
  select e.* into v from edicao e join acampamento a on a.id = e.acampamento_id
  where a.slug = p_slug and e.cerco_codigo = p_codigo and e.encerrada_em is null for update of e; -- uma inscrição por vez
  if not found or not v.cerco_aberto then return 'fechado'; end if;
  if p_hora is null or p_hora not between 0 and 23 then return 'invalido'; end if;
  if not exists (select 1 from servo where id = p_servo and edicao_id = v.id and status = 'ATIVO') then return 'invalido'; end if;
  if (select count(*) from servo where edicao_id = v.id and status = 'ATIVO' and cerco_hora = p_hora and id <> p_servo) >= v.cerco_max then return 'lotado'; end if;
  update servo set cerco_hora = p_hora, cerco_em = now() where id = p_servo;
  return 'ok';
end $$;
revoke all on function app.cerco_ver(text,text), app.cerco_inscrever(text,text,uuid,int) from public;
grant execute on function app.cerco_ver(text,text), app.cerco_inscrever(text,text,uuid,int) to acamp_app;
