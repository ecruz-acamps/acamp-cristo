// Ações da equipe sobre a fila. Recebem uma transação já no contexto do acampamento.
import { STATUS } from "./prefichas.mjs";

export async function agir(tx, { acampamentoId, id, acao, status, texto }) {
  const [f] = await tx`select status, recusas_seguidas from app.pre_ficha where id = ${id} for no key update`;
  if (!f) return false;
  const anotar = (tipo, t) => tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
    values (${acampamentoId}, ${id}, ${tipo}, ${t})`;
  const naFila = f.status === "aguardando" || f.status === "em_contato";

  if (acao === "status") {
    // retirada exige fluxo próprio (justificativa); não entra nem sai pelo seletor
    if (!(status in STATUS) || status === f.status || status === "retirado") return false;
    const zera = status === "confirmado" || status === "participou";
    await tx`update app.pre_ficha set status = ${status}, recusas_seguidas = ${zera ? 0 : f.recusas_seguidas} where id = ${id}`;
    await anotar("status", `${STATUS[f.status]} → ${STATUS[status]}${texto ? ": " + texto : ""}`);
  } else if (acao === "retirar") {
    if (texto.length < 10 || f.status === "retirado" || f.status === "participou") return false;
    await tx`update app.pre_ficha set status = 'retirado' where id = ${id}`;
    await anotar("retirada", texto);
  } else if (acao === "observacao") {
    if (!texto) return false;
    await anotar("observacao", texto);
  } else if (acao === "recusa" || acao === "fim_da_fila") {
    if (!texto || !naFila) return false;
    const n = f.recusas_seguidas + 1;
    if (acao === "recusa") await anotar("recusa", texto);
    const [{ limite }] = await tx`select recusas_para_fim as limite from app.acampamento`;
    if (acao === "fim_da_fila" || (limite > 0 && n >= limite)) {
      await tx`update app.pre_ficha set entrada_fila_em = clock_timestamp(), recusas_seguidas = 0, status = 'aguardando' where id = ${id}`;
      await anotar("fim_da_fila", acao === "recusa" ? `${n} recusas seguidas` : texto);
    } else {
      await tx`update app.pre_ficha set recusas_seguidas = ${n} where id = ${id}`;
    }
  } else return false;
  return true;
}
