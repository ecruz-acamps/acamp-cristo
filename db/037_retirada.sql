-- Retirada da fila pela coordenação (com justificativa), como no sistema antigo.
alter table app.pre_ficha_historico
  drop constraint pre_ficha_historico_tipo_check,
  add constraint pre_ficha_historico_tipo_check check (tipo in
    ('inscricao','status','observacao','recusa','fim_da_fila','acampamento','preferencia','conjuge','edicao','modalidade','retirada','retirada'));
