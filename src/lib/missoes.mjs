/** Sobe ou desce uma missão e grava a ordem de todas. Recebe a transação já no contexto do acampamento. */
export async function moverMissao(tx, id, passo) {
  const lista = await tx`select e.id from app.edicao e join app.modalidade m on m.valor = e.modalidade
    order by (e.encerrada_em is not null), e.ordem nulls first, m.ordem, e.numero desc`;
  const i = lista.findIndex((e) => e.id === id), j = i + (passo < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= lista.length) return false;
  const ids = lista.map((e) => e.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  for (const [n, x] of ids.entries()) await tx`update app.edicao set ordem = ${n + 1} where id = ${x}`;
  return true;
}
