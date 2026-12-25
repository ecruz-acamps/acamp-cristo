-- Endereço público, login externo e envio de e-mail passam a ser configurados pela tela (valem sobre o .env).
-- Os segredos chegam aqui já cifrados pela aplicação.
create table app.config (
  chave text primary key check (chave in ('URL_PUBLICA','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_DOMINIO',
    'ENTRA_TENANT_ID','ENTRA_CLIENT_ID','ENTRA_CLIENT_SECRET','SSO_OBRIGATORIO_ADMIN','CONTA_EMERGENCIA',
    'SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_SENHA','SMTP_DE')),
  valor text not null,
  alterado_por uuid,
  alterado_em timestamptz not null default now()
);
-- o servidor precisa ler antes de qualquer login (e-mail de recuperação, botões da tela de entrada)
create function app.config_ler() returns table (chave text, valor text)
language sql stable security definer set search_path = app, pg_temp as
  $$ select chave, valor from config $$;

-- Só o administrador da plataforma grava. Valor null apaga. p_desvincular: provedores cujos vínculos deixaram de valer.
create function app.config_gravar(p_valores jsonb, p_desvincular text[]) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not app.sou_plataforma() then return false; end if;
  delete from config c where p_valores ? c.chave and p_valores->>c.chave is null;
  insert into config (chave, valor, alterado_por)
    select key, value, app.conta_atual() from jsonb_each_text(p_valores) where value is not null
    on conflict (chave) do update set valor = excluded.valor, alterado_por = excluded.alterado_por, alterado_em = now();
  delete from conta_externa where provedor = any(p_desvincular);
  return true;
end $$;

create function app.plataforma_vinculada() returns boolean
language sql stable security definer set search_path = app, pg_temp as
  $$ select exists (select 1 from conta_externa e join conta c on c.id = e.conta_id where c.plataforma) $$;

revoke all on function app.config_ler(), app.config_gravar(jsonb, text[]), app.plataforma_vinculada() from public;
grant execute on function app.config_ler(), app.config_gravar(jsonb, text[]), app.plataforma_vinculada() to acamp_app;
