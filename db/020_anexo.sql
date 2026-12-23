-- Ficha de papel preenchida (foto ou PDF) guardada junto da participação. Tem dados de saúde:
-- só quem edita pré-fichas envia, vê ou remove.
create table if not exists app.ficha_anexo (
  id uuid primary key default gen_random_uuid(),
  acampamento_id uuid not null, edicao_id uuid not null, pre_ficha_id bigint not null,
  nome text not null, tipo text not null check (tipo in ('application/pdf','image/jpeg','image/png')),
  dados bytea not null check (length(dados) <= 8388608),
  em timestamptz not null default now(),
  foreign key (edicao_id, pre_ficha_id) references app.participacao (edicao_id, pre_ficha_id) on delete cascade,
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id)
);
alter table app.ficha_anexo enable row level security;
create policy do_tenant on app.ficha_anexo to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy quem on app.ficha_anexo as restrictive to acamp_app using ((select app.tem_permissao(array['*','prefichas.editar'])));
grant select, insert, delete on app.ficha_anexo to acamp_app;
