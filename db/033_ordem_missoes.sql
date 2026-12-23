-- Ordem das missões escolhida na tela. Sem ordem (missão nova) aparece primeiro.
alter table app.edicao add column ordem int;
grant update (ordem) on app.edicao to acamp_app;
