/** Só conta quem serviu de fato: servo ativo em missão já encerrada. */
export const participacoes = (tx: any) => tx`select p.id::text as "pessoaId", p.nome, e.numero || 'º ' || m.rotulo as missao, e.modalidade as tipo, t.nome as setor, s.funcao
  from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.edicao e on e.id = s.edicao_id join app.modalidade m on m.valor = e.modalidade
  join app.setor t on t.id = s.setor_id where s.status = 'ATIVO' and e.encerrada_em is not null and s.funcao <> 'INTEGRANTE'
  order by e.data_inicio nulls first, e.numero`;
