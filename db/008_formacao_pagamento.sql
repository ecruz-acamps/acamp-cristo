-- Formações (presença do servo) e pagamentos (visíveis só a quem vê o quadrante inteiro).
alter table app.edicao
  add column valor_interna numeric(10,2) not null default 160 check (valor_interna >= 0),
  add column valor_externa numeric(10,2) not null default 80 check (valor_externa >= 0);
alter table app.servo
  add column formacao1 boolean, add column formacao2 boolean, add column formacao3 boolean,
  add column motivo_falta1 text, add column motivo_falta2 text, add column motivo_falta3 text,
  add constraint servo_tenant_uk unique (acampamento_id, id);

create table app.servo_pagamento (
  servo_id uuid primary key,
  acampamento_id uuid not null,
  forma text check (forma in ('DINHEIRO','PIX','DÉBITO','ISENTO','PAGO OUTRA MISSAO')),
  valor numeric(10,2) check (valor >= 0),
  pago boolean not null default false,
  foreign key (acampamento_id, servo_id) references app.servo (acampamento_id, id) on delete cascade
);
alter table app.servo_pagamento enable row level security;
create policy do_tenant on app.servo_pagamento to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy ver on app.servo_pagamento as restrictive for select to acamp_app
  using ((select app.tem_permissao(array['*','quadrante.ver','quadrante.editar'])));
create policy incluir on app.servo_pagamento as restrictive for insert to acamp_app
  with check ((select app.tem_permissao(array['*','quadrante.editar'])));
create policy alterar on app.servo_pagamento as restrictive for update to acamp_app
  using ((select app.tem_permissao(array['*','quadrante.editar'])));
grant select, insert on app.servo_pagamento to acamp_app;
grant update (forma, valor, pago) on app.servo_pagamento to acamp_app;
grant update (formacao1, formacao2, formacao3, motivo_falta1, motivo_falta2, motivo_falta3) on app.servo to acamp_app;
grant update (valor_interna, valor_externa) on app.edicao to acamp_app;

create function app.proteger_pagamento() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if exists (select 1 from servo s join edicao e on e.id = s.edicao_id where s.id = new.servo_id and e.encerrada_em is not null) then
    raise exception 'Edição encerrada';
  end if;
  return new;
end $$;
create trigger proteger_pagamento before insert or update on app.servo_pagamento for each row execute function app.proteger_pagamento();

create or replace function app.proteger_servo() returns trigger language plpgsql as $$
begin
  if exists (select 1 from app.edicao e where e.id = coalesce(new.edicao_id, old.edicao_id) and e.encerrada_em is not null) then
    raise exception 'Edição encerrada';
  end if;
  if tg_op = 'UPDATE' and current_user = 'acamp_app' and not app.tem_permissao(array['*','quadrante.editar'])
     and (new.setor_id, new.funcao, new.pessoa_id, new.edicao_id, new.formacao1, new.formacao2, new.formacao3, new.motivo_falta1, new.motivo_falta2, new.motivo_falta3)
       is distinct from (old.setor_id, old.funcao, old.pessoa_id, old.edicao_id, old.formacao1, old.formacao2, old.formacao3, old.motivo_falta1, old.motivo_falta2, old.motivo_falta3) then
    raise exception 'Coordenador não altera setor, função nem formação';
  end if;
  return coalesce(new, old);
end $$;
