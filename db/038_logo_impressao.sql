-- Logo próprio da ficha impressa; sem ele, usa o logo do acampamento.
alter table app.acampamento add column logo_impressao bytea check (length(logo_impressao) <= 307200);
grant update (logo_impressao) on app.acampamento to acamp_app;
