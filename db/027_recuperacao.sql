-- "Esqueci minha senha": link de uso único por e-mail, válido por 1 hora. Só o hash do código fica no banco.
create table app.redefinicao (
  token_hash text primary key,
  conta_id uuid not null references app.conta on delete cascade,
  expira_em timestamptz not null default now() + interval '1 hour'
);
create index on app.redefinicao (conta_id);

create function app.redefinicao_pedir(p_email text, p_hash text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  delete from redefinicao where expira_em < now();
  if not app.permitir_envio('redefinir:' || p_email, 3) then return false; end if;
  select id into v from conta where email = p_email;
  if v is null then return false; end if;
  insert into redefinicao (token_hash, conta_id) values (p_hash, v);
  return true;
end $$;

create function app.redefinicao_valida(p_hash text) returns boolean language sql stable security definer set search_path = app, pg_temp as
  $$ select exists (select 1 from redefinicao where token_hash = p_hash and expira_em > now()) $$;

-- troca a senha, encerra as sessões e invalida todos os links da conta
create function app.redefinicao_usar(p_hash text, p_senha text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  delete from redefinicao where token_hash = p_hash and expira_em > now() returning conta_id into v;
  if v is null then return false; end if;
  update conta set senha_hash = p_senha, trocar_senha = false where id = v;
  delete from sessao where conta_id = v;
  delete from redefinicao where conta_id = v;
  delete from tentativa_login where email = (select email from conta where id = v);
  return true;
end $$;
revoke all on function app.redefinicao_pedir(text, text), app.redefinicao_valida(text), app.redefinicao_usar(text, text) from public;
grant execute on function app.redefinicao_pedir(text, text), app.redefinicao_valida(text), app.redefinicao_usar(text, text) to acamp_app;

-- endereços de acampamento que colidiriam com telas do sistema
alter table app.acampamento add constraint slug_reservado check (slug not in ('conta','esqueci','redefinir')) not valid;
