-- Avisos no celular (Web Push) para o participante quando a situação da pré-ficha muda. Desligado por padrão.
alter table app.acampamento add column avisos_status boolean not null default false;
grant update (avisos_status) on app.acampamento to acamp_app;

-- o app não lê estas tabelas: só chega a elas pelas funções abaixo
create table app.push_chaves (id boolean primary key default true check (id), publica text not null, privada text not null);
create table app.push_inscricao (
  id bigint generated always as identity primary key,
  participante_id uuid not null references app.participante on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 1000), p256dh text not null, auth text not null,
  falhas int not null default 0, criado_em timestamptz not null default now()
);
create index on app.push_inscricao (participante_id);
alter table app.push_chaves enable row level security;
alter table app.push_inscricao enable row level security;

-- guarda o primeiro par de chaves e devolve sempre o que está guardado
create function app.push_chaves_obter(p_publica text, p_privada text) returns table (publica text, privada text)
language sql security definer set search_path = app, pg_temp as $$
  insert into push_chaves (publica, privada) values (p_publica, p_privada) on conflict (id) do nothing;
  select publica, privada from push_chaves;
$$;
create function app.part_avisos_ligados(p_slug text) returns boolean language sql stable security definer set search_path = app, pg_temp as
  $$ select coalesce((select avisos_status from acampamento where slug = p_slug), false) $$;
create function app.part_aviso_gravar(p_slug text, p_sessao text, p_endpoint text, p_p256dh text, p_auth text) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.part_id(p_slug, p_sessao);
begin
  if v is null or not app.part_avisos_ligados(p_slug) then return false; end if;
  insert into push_inscricao (participante_id, endpoint, p256dh, auth) values (v, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set participante_id = v, p256dh = p_p256dh, auth = p_auth, falhas = 0;
  -- no máximo 10 aparelhos por pessoa
  delete from push_inscricao where participante_id = v and id not in
    (select id from push_inscricao where participante_id = v order by criado_em desc, id desc limit 10);
  return true;
end $$;
create function app.part_aviso_remover(p_slug text, p_sessao text, p_endpoint text) returns void language sql security definer set search_path = app, pg_temp as
  $$ delete from push_inscricao where participante_id = app.part_id(p_slug, p_sessao) and endpoint = p_endpoint $$;
create function app.push_destinos(p_ficha bigint) returns table (id bigint, endpoint text, p256dh text, auth text, nome text, slug text)
language sql stable security definer set search_path = app, pg_temp as $$
  select i.id, i.endpoint, i.p256dh, i.auth, a.nome, a.slug from pre_ficha f
    join acampamento a on a.id = f.acampamento_id and a.avisos_status
    join push_inscricao i on i.participante_id = f.participante_id
  where f.id = p_ficha and f.status in ('aguardando','em_contato','confirmado','participou')
$$;
-- entregue zera as falhas; aparelho que sumiu (404/410) ou falhou 5 vezes sai
create function app.push_resultado(p_id bigint, p_ok boolean, p_sumiu boolean) returns void language sql security definer set search_path = app, pg_temp as $$
  update push_inscricao set falhas = case when p_ok then 0 else falhas + 1 end where id = p_id;
  delete from push_inscricao where id = p_id and (p_sumiu or falhas >= 5);
$$;

create function app.avisar_status() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if new.status is distinct from old.status and new.participante_id is not null then perform pg_notify('ficha_status', new.id::text); end if;
  return null;
end $$;
create trigger avisar_status after update of status on app.pre_ficha for each row execute function app.avisar_status();

revoke all on function app.push_chaves_obter(text, text), app.part_avisos_ligados(text), app.part_aviso_gravar(text, text, text, text, text),
  app.part_aviso_remover(text, text, text), app.push_destinos(bigint), app.push_resultado(bigint, boolean, boolean) from public;
grant execute on function app.push_chaves_obter(text, text), app.part_avisos_ligados(text), app.part_aviso_gravar(text, text, text, text, text),
  app.part_aviso_remover(text, text, text), app.push_destinos(bigint), app.push_resultado(bigint, boolean, boolean) to acamp_app;
