-- O que falta para receber a fila do app antigo de pré-fichas.
alter table app.acampamento add column recusas_para_fim int not null default 2 check (recusas_para_fim between 0 and 10);
alter table app.modalidade add column sexo text check (sexo in ('masculino','feminino'));
alter table app.modalidade drop constraint modalidade_regra_check,
  add constraint modalidade_regra_check check (regra in ('idade','senior','casais'));

alter table app.pre_ficha add column origem_id bigint,   -- número da ficha no sistema antigo
  alter column email drop not null,                      -- fichas importadas podem não ter
  drop constraint pre_ficha_status_check,
  add constraint pre_ficha_status_check check (status in ('aguardando','em_contato','confirmado','desistiu','participou','retirado'));
create unique index pre_ficha_origem_uk on app.pre_ficha (acampamento_id, origem_id);

alter table app.pre_ficha_historico add column autor text,
  drop constraint pre_ficha_historico_tipo_check,
  add constraint pre_ficha_historico_tipo_check check (tipo in
    ('inscricao','status','observacao','recusa','fim_da_fila','acampamento','preferencia','conjuge','edicao','modalidade','retirada'));

create or replace function app.registrar_inscricao() returns trigger language plpgsql as $$
begin
  insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, em)
  values (new.acampamento_id, new.id, 'inscricao', new.criado_em);
  return null;
end $$;
