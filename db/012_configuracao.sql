-- Telas de configuração do acampamento. Quem altera: "configuracao.gerenciar" (o Administrador já tem, por "*").
alter table app.tribo add column ativa boolean not null default true;

grant update (nome, termos, recusas_para_fim) on app.acampamento to acamp_app;
create policy configurar on app.acampamento for update to acamp_app
  using (id = app.acampamento_atual() and app.tem_permissao(array['*','configuracao.gerenciar'])) with check (id = app.acampamento_atual());

grant insert, update, delete on app.tribo, app.setor to acamp_app;
grant insert on app.modalidade to acamp_app;
grant update (rotulo, idade_min, idade_max, ordem, ativa, sexo) on app.modalidade to acamp_app;
do $$ declare t text; begin
  foreach t in array array['modalidade','tribo','setor'] loop
    execute format('create policy conf_incluir on app.%I as restrictive for insert to acamp_app with check ((select app.tem_permissao(array[''*'',''configuracao.gerenciar''])))', t);
    execute format('create policy conf_alterar on app.%I as restrictive for update to acamp_app using ((select app.tem_permissao(array[''*'',''configuracao.gerenciar''])))', t);
    execute format('create policy conf_apagar on app.%I as restrictive for delete to acamp_app using ((select app.tem_permissao(array[''*'',''configuracao.gerenciar''])))', t);
  end loop;
end $$;

-- Há regras de valor e de liderança presas a estes nomes.
create function app.proteger_setor() returns trigger language plpgsql as $$
begin
  if current_user = 'acamp_app' and old.nome in ('LÍDERES','EVANGELIZAÇÃO','CONDUÇÃO/PREGADOR')
     and (tg_op = 'DELETE' or new.nome is distinct from old.nome) then
    raise exception 'Setor usado pelas regras do sistema';
  end if;
  return coalesce(new, old);
end $$;
create trigger proteger_setor before update or delete on app.setor for each row execute function app.proteger_setor();

-- Bloquear e desbloquear pessoa é só do administrador.
create function app.proteger_bloqueio() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if session_user = 'acamp_app' and new.bloqueada_em is distinct from (case when tg_op = 'UPDATE' then old.bloqueada_em end)
     and not app.tem_permissao(array['*']) then
    raise exception 'Só o administrador bloqueia ou desbloqueia';
  end if;
  return new;
end $$;
create trigger proteger_bloqueio before insert or update on app.pessoa for each row execute function app.proteger_bloqueio();
