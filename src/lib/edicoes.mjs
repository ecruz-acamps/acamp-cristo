// Recebem uma transação já no contexto do acampamento. Edição encerrada não muda.
async function aberta(tx, edicaoId) {
  const [e] = await tx`select id, modalidade, numero, encerrada_em from app.edicao where id = ${edicaoId} for update`;
  return e && !e.encerrada_em ? e : null;
}
const anotar = (tx, a, ficha, texto) => tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
  values (${a}, ${ficha}, 'acampamento', ${texto})`;

export async function incluir(tx, a, edicaoId, fichaId) {
  const e = await aberta(tx, edicaoId);
  const [f] = e ? await tx`select id, modalidade, status from app.pre_ficha where id = ${fichaId} for no key update` : [];
  if (!f || f.modalidade !== e.modalidade || !["aguardando", "em_contato", "confirmado"].includes(f.status)) return false;
  const [{ outra }] = await tx`select app.em_edicao_aberta(${fichaId}) as outra`;
  if (outra) return false; // já está nesta ou em outra edição aberta
  await tx`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id) values (${a}, ${edicaoId}, ${fichaId})`;
  await tx`update app.pre_ficha set status = 'confirmado', recusas_seguidas = 0 where id = ${fichaId}`;
  await anotar(tx, a, fichaId, `Incluído(a) na edição ${e.numero}`);
  return true;
}

// Sai da edição e volta para a fila ("Aguardando"), na posição que tinha: a data de entrada não muda.
export async function retirar(tx, a, edicaoId, fichaId) {
  const e = await aberta(tx, edicaoId);
  if (!e) return false;
  const r = await tx`delete from app.participacao where edicao_id = ${edicaoId} and pre_ficha_id = ${fichaId}`;
  if (r.count) {
    await tx`update app.pre_ficha set status = 'aguardando' where id = ${fichaId} and status = 'confirmado'`;
    await anotar(tx, a, fichaId, `Retirado(a) da edição ${e.numero}; voltou para a fila`);
  }
  return r.count > 0;
}

export async function definirTribo(tx, edicaoId, fichaId, triboId) {
  if (!(await aberta(tx, edicaoId))) return false;
  const r = await tx`update app.participacao set tribo_id = ${triboId} where edicao_id = ${edicaoId} and pre_ficha_id = ${fichaId}`;
  return r.count > 0;
}

export async function encerrar(tx, a, edicaoId) {
  const e = await aberta(tx, edicaoId);
  if (!e) return false;
  const fichas = await tx`select f.id from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id
    where p.edicao_id = ${edicaoId} and f.status = 'confirmado'`;
  for (const { id } of fichas) {
    await tx`update app.pre_ficha set status = 'participou' where id = ${id}`;
    await anotar(tx, a, id, `Participou da edição ${e.numero}`);
  }
  await tx`update app.edicao set encerrada_em = now() where id = ${edicaoId}`;
  return true;
}

/** Reabre a missão: quem "participou" dela volta a confirmado (o banco só deixa o administrador geral). */
export async function reabrir(tx, a, edicaoId) {
  const [e] = await tx`select numero from app.edicao where id = ${edicaoId} and encerrada_em is not null for update`;
  if (!e) return false;
  await tx`update app.edicao set encerrada_em = null where id = ${edicaoId}`;
  const fichas = await tx`select f.id from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id
    where p.edicao_id = ${edicaoId} and f.status = 'participou'`;
  for (const { id } of fichas) {
    await tx`update app.pre_ficha set status = 'confirmado' where id = ${id}`;
    await anotar(tx, a, id, `Edição ${e.numero} reaberta`);
  }
  return true;
}

/** Registra quem fez um acampamento já encerrado, qualquer que seja o status da ficha. */
export async function registrarQuemFez(tx, a, edicaoId, fichaId, triboId) {
  const [e] = await tx`select numero from app.edicao where id = ${edicaoId} and encerrada_em is not null for update`;
  const [f] = e ? await tx`select id from app.pre_ficha where id = ${fichaId} for no key update` : [];
  if (!f) return false;
  const r = await tx`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id, tribo_id) values (${a}, ${edicaoId}, ${fichaId}, ${triboId})
    on conflict do nothing`;
  if (!r.count) return false;
  await tx`update app.pre_ficha set status = 'participou', recusas_seguidas = 0 where id = ${fichaId}`;
  await anotar(tx, a, fichaId, `Registrado(a) como quem fez a edição ${e.numero}`);
  return true;
}

/** Desfaz um registro marcado por engano. Sem outro acampamento feito, a ficha volta a "confirmado". */
export async function desfazerQuemFez(tx, a, edicaoId, fichaId) {
  const [e] = await tx`select numero from app.edicao where id = ${edicaoId} and encerrada_em is not null for update`;
  if (!e) return false;
  const r = await tx`delete from app.participacao where edicao_id = ${edicaoId} and pre_ficha_id = ${fichaId}`;
  if (!r.count) return false;
  await tx`update app.pre_ficha set status = 'confirmado' where id = ${fichaId} and status = 'participou' and not exists (
    select 1 from app.participacao p join app.edicao x on x.id = p.edicao_id where p.pre_ficha_id = ${fichaId} and x.encerrada_em is not null)`;
  await anotar(tx, a, fichaId, `Registro na edição ${e.numero} removido`);
  return true;
}
