-- Login em duas etapas (TOTP). Segredo por conta; o app só chega a ele por estas funções.
alter table app.conta
  add column totp_segredo text,
  add column totp_pendente text,
  add column totp_ultimo bigint,
  add column totp_reserva text[] not null default '{}';

create function app.totp_buscar(p_email text) returns table (conta_id uuid, segredo text)
language sql security definer set search_path = app, pg_temp as
  $$ select id, totp_segredo from conta where email = p_email and totp_segredo is not null $$;
-- cada código vale uma vez só
create function app.totp_usar(p_conta uuid, p_passo bigint) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update conta set totp_ultimo = p_passo where id = p_conta and (totp_ultimo is null or totp_ultimo < p_passo);
  return found;
end $$;
create function app.totp_reserva_usar(p_conta uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update conta set totp_reserva = array_remove(totp_reserva, p_hash) where id = p_conta and p_hash = any(totp_reserva);
  return found;
end $$;

-- Daqui para baixo, só o dono da sessão.
create function app.totp_estado(p_sessao text) returns table (ativo boolean, pendente text, reservas int)
language sql security definer set search_path = app, pg_temp as $$
  select c.totp_segredo is not null, c.totp_pendente, cardinality(c.totp_reserva)
  from sessao s join conta c on c.id = s.conta_id where s.token_hash = p_sessao and s.expira_em > now()
$$;
create function app.totp_preparar(p_sessao text, p_segredo text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update conta set totp_pendente = p_segredo where totp_segredo is null
    and id = (select conta_id from sessao where token_hash = p_sessao and expira_em > now())
$$;
create function app.totp_ativar(p_sessao text, p_passo bigint, p_reservas text[]) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select conta_id into v from sessao where token_hash = p_sessao and expira_em > now();
  update conta set totp_segredo = totp_pendente, totp_pendente = null, totp_ultimo = p_passo, totp_reserva = p_reservas
    where id = v and totp_pendente is not null;
  if not found then return false; end if;
  delete from sessao where conta_id = v and token_hash <> p_sessao;
  return true;
end $$;
create function app.totp_desativar(p_sessao text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update conta set totp_segredo = null, totp_pendente = null, totp_ultimo = null, totp_reserva = '{}'
    where id = (select conta_id from sessao where token_hash = p_sessao and expira_em > now())
$$;

revoke all on function app.totp_buscar(text), app.totp_usar(uuid,bigint), app.totp_reserva_usar(uuid,text), app.totp_estado(text),
  app.totp_preparar(text,text), app.totp_ativar(text,bigint,text[]), app.totp_desativar(text) from public;
grant execute on function app.totp_buscar(text), app.totp_usar(uuid,bigint), app.totp_reserva_usar(uuid,text), app.totp_estado(text),
  app.totp_preparar(text,text), app.totp_ativar(text,bigint,text[]), app.totp_desativar(text) to acamp_app;
