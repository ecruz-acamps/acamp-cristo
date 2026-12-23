-- Só o administrador geral ('*') inclui servos no quadrante, por qualquer caminho.
create or replace function app.so_admin_inclui_servo() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and not app.tem_permissao(array['*']) then
    raise exception 'REGRA: Só o administrador geral pode cadastrar servos no quadrante.';
  end if;
  return new;
end $$;
revoke all on function app.so_admin_inclui_servo() from public;
-- o nome começa com "a" para rodar antes das outras regras e a mensagem ser esta
create trigger a_so_admin_inclui_servo before insert on app.servo for each row execute function app.so_admin_inclui_servo();
