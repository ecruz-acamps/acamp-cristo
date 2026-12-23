-- Dados de pessoas trazidos do Quadrante, e o bloqueio permanente.
alter table app.pessoa
  add column cpf text, add column email text, add column bairro text, add column endereco text,
  add column paroquia text, add column nascimento text,
  add column bloqueada_em timestamptz, add column bloqueio_motivo text,
  add column origem_quadrante int,
  add constraint pessoa_origem_quadrante_uk unique (acampamento_id, origem_quadrante);
alter table app.servo add column observacoes text;

create function app.barrar_bloqueada() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and exists (select 1 from pessoa where id = new.pessoa_id and bloqueada_em is not null) then
    raise exception 'Pessoa bloqueada para servir';
  end if;
  return new;
end $$;
create trigger barrar_bloqueada before insert or update of pessoa_id on app.servo for each row execute function app.barrar_bloqueada();
