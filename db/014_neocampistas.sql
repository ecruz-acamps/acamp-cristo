-- Ficha do neocampista: os dados do acampamento ficam na participação; os da pessoa, na pré-ficha.
alter table app.edicao add column valor_campista numeric(10,2) not null default 300 check (valor_campista >= 0);
grant update (valor_campista) on app.edicao to acamp_app;

alter table app.participacao
  add column numero int check (numero between 1 and 9999),
  add column nucleo_id uuid,
  add column altura numeric(3,2) check (altura between 0.5 and 2.5),
  add column peso numeric(5,1) check (peso between 20 and 300),
  add column camiseta text check (camiseta in ('PP','P','M','G','GG','X1','X2','X3','XG','X4')),
  add column pagamento_forma text check (pagamento_forma in ('DINHEIRO','PIX','DÉBITO','ISENTO','PAGO OUTRA MISSAO')),
  add column pago boolean not null default false,
  add column observacao text,
  add constraint participacao_numero_uk unique (edicao_id, numero),
  add foreign key (acampamento_id, nucleo_id) references app.nucleo (acampamento_id, id) on delete set null (nucleo_id);
grant update (numero, nucleo_id, altura, peso, camiseta, pagamento_forma, pago, observacao) on app.participacao to acamp_app;

create table app.desistencia (
  id bigint generated always as identity primary key,
  acampamento_id uuid not null, edicao_id uuid not null,
  numero int, nome text not null, nucleo text, motivo text not null,
  conta_id uuid default app.conta_atual(), em timestamptz not null default now(),
  foreign key (acampamento_id, edicao_id) references app.edicao (acampamento_id, id)
);
alter table app.desistencia enable row level security;
create policy do_tenant on app.desistencia to acamp_app using (acampamento_id = app.acampamento_atual()) with check (acampamento_id = app.acampamento_atual());
create policy quem on app.desistencia as restrictive to acamp_app using ((select app.tem_permissao(array['*','prefichas.ver','prefichas.editar'])));
grant select, insert on app.desistencia to acamp_app;

-- A equipe corrige erro de digitação da ficha de papel; só quem edita pré-fichas.
grant update (nome_completo, data_nascimento, telefone, cidade, uf, dados) on app.pre_ficha to acamp_app;
create function app.proteger_dados_ficha() returns trigger language plpgsql as $$
begin
  if current_user = 'acamp_app' and not app.tem_permissao(array['*','prefichas.editar'])
     and (new.nome_completo, new.data_nascimento, new.telefone, new.cidade, new.uf, new.dados)
       is distinct from (old.nome_completo, old.data_nascimento, old.telefone, old.cidade, old.uf, old.dados) then
    raise exception 'Sem permissão para alterar os dados da ficha';
  end if;
  return new;
end $$;
create trigger proteger_dados_ficha before update on app.pre_ficha for each row execute function app.proteger_dados_ficha();
