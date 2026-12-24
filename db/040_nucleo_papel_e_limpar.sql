-- Fichas de papel entregues por cada núcleo, digitadas à mão. Em branco, o controle calcula sozinho.
create table app.nucleo_recebidas (
  acampamento_id uuid not null references app.acampamento on delete cascade,
  edicao_id uuid not null, nucleo_id uuid not null,
  recebidas int not null check (recebidas between 1 and 9999),
  primary key (edicao_id, nucleo_id),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id) on delete cascade,
  foreign key (acampamento_id, nucleo_id) references app.nucleo (acampamento_id, id) on delete cascade
);
alter table app.nucleo_recebidas enable row level security;
create policy do_tenant on app.nucleo_recebidas to acamp_app using (acampamento_id = app.acampamento_atual())
  with check (acampamento_id = app.acampamento_atual() and app.tem_permissao(array['*','prefichas.editar']));
grant select, insert, update, delete on app.nucleo_recebidas to acamp_app;

-- Apagar o preenchimento de um cartão (teste ou envio por engano): volta em branco, mesma contra-senha.
create function app.ficha_limpar(p_id uuid) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not app.tem_permissao(array['*','prefichas.editar']) then return false; end if;
  perform 1 from ficha_online where id = p_id and acampamento_id = app.acampamento_atual() and status in ('ENVIADA','DEVOLVIDA') for update;
  if not found then return false; end if;
  perform app.ficha_liberar(p_id);
  return true;
end $$;
revoke all on function app.ficha_limpar(uuid) from public;
grant execute on function app.ficha_limpar(uuid) to acamp_app;
