-- Logo e cores de cada acampamento.
alter table app.acampamento
  add column cor_principal text check (cor_principal ~ '^#[0-9a-f]{6}$'),
  add column cor_destaque text check (cor_destaque ~ '^#[0-9a-f]{6}$'),
  add column logo bytea check (length(logo) <= 307200);
grant update (cor_principal, cor_destaque, logo) on app.acampamento to acamp_app;
-- as páginas públicas também usam a marca
create function app.marca(p_slug text) returns table (cor_principal text, cor_destaque text, logo_versao text)
language sql stable security definer set search_path = app, pg_temp as
  $$ select cor_principal, cor_destaque, left(md5(logo), 8) from acampamento where slug = p_slug $$;
create function app.marca_logo(p_slug text) returns bytea language sql stable security definer set search_path = app, pg_temp as
  $$ select logo from acampamento where slug = p_slug $$;
revoke all on function app.marca(text), app.marca_logo(text) from public;
grant execute on function app.marca(text), app.marca_logo(text) to acamp_app;
