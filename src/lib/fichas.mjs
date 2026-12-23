// Ficha do neocampista (papel). Recebem uma transação já no contexto do acampamento.
import { incluir, retirar } from "./edicoes.mjs";
import { FORMAS } from "./pagamentos.mjs";

const CAMISETAS = ["PP","P","M","G","GG","X1","X2","X3","XG","X4"];
const falha = (campo) => { throw new Error(`campo:${campo}`); };
const numero = (v, min, max, campo) => {
  if (!v) return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max ? n : falha(campo);
};

export function ler(e) {
  const t = (k, max = 200) => String(e[k] ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const nome = t("nome", 150), nascimento = t("nascimento"), telefone = t("telefone", 30), cidade = t("cidade", 80), uf = t("uf").toUpperCase();
  if (nome.length < 3) falha("nome");
  const d = new Date(`${nascimento}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== nascimento || d > new Date()) falha("nascimento");
  if (telefone.replace(/\D/g, "").length < 8) falha("telefone");
  if (!cidade) falha("cidade");
  if (!/^[A-Z]{2}$/.test(uf)) falha("uf");
  let altura = numero(e.altura, 0.5, 250, "altura");
  if (altura > 2.5) altura = altura / 100; // digitada em centímetros
  if (altura !== null && (altura < 0.5 || altura > 2.5)) falha("altura");
  const sexo = t("sexo");
  const ficha = numero(e.numero, 1, 9999, "numero");
  if (ficha !== null && !Number.isInteger(ficha)) falha("numero");
  return {
    pessoa: { nome, nascimento, telefone, cidade, uf },
    dados: { sexo: ["masculino", "feminino"].includes(sexo) ? sexo : falha("sexo"), cpf: t("cpf", 20), bairro: t("bairro", 80), logradouro: t("endereco") },
    part: {
      numero: ficha, nucleo_id: t("nucleo") || null, altura, peso: numero(e.peso, 20, 300, "peso"),
      camiseta: CAMISETAS.includes(t("camiseta")) ? t("camiseta") : null,
      pagamento_forma: FORMAS.includes(t("forma")) ? t("forma") : null, pago: !!e.pago, observacao: t("observacao", 1000) || null,
    },
  };
}

/** Cria a pessoa (sem fichaId) ou atualiza a ficha de quem já está na edição ou na fila. */
export async function gravar(tx, a, edicaoId, fichaId, entrada) {
  const { pessoa: p, dados, part } = ler(entrada);
  const [e] = await tx`select modalidade from app.edicao where id = ${edicaoId} and encerrada_em is null for update`;
  if (!e) falha("edicao");
  let id = fichaId;
  if (!id) {
    const cpf = dados.cpf.replace(/\D/g, "");
    const [igual] = await tx`select id from app.pre_ficha where (lower(nome_completo) = lower(${p.nome})
      or (${cpf.length} = 11 and regexp_replace(coalesce(dados->>'cpf',''), '[^0-9]', '', 'g') = ${cpf})) and modalidade = ${e.modalidade}
      and status in ('aguardando','em_contato','confirmado') limit 1`;
    if (igual && !entrada.homonimo) falha(`existe:${igual.id}`);
    [{ id }] = await tx`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
      values (${a}, ${e.modalidade}, ${p.nome}, ${p.nascimento}, ${p.telefone}, ${p.cidade}, ${p.uf}, ${tx.json({ ...dados, origem: "papel" })}, '[]') returning id`;
  } else {
    await tx`update app.pre_ficha set nome_completo = ${p.nome}, data_nascimento = ${p.nascimento}, telefone = ${p.telefone},
      cidade = ${p.cidade}, uf = ${p.uf}, dados = dados || ${tx.json(dados)} where id = ${id}`;
  }
  const [ja] = await tx`select 1 from app.participacao where edicao_id = ${edicaoId} and pre_ficha_id = ${id}`;
  if (!ja && !(await incluir(tx, a, edicaoId, id))) falha("incluir");
  if (part.numero === null) {
    const [atual] = await tx`select numero from app.participacao where edicao_id = ${edicaoId} and pre_ficha_id = ${id}`;
    part.numero = atual.numero ?? (await tx`select coalesce(max(numero), 0) + 1 as n from (select numero from app.participacao where edicao_id = ${edicaoId}
      union all select numero from app.ficha_online where edicao_id = ${edicaoId}) x`)[0].n;
  }
  const [dono] = await tx`select 1 from app.participacao where edicao_id = ${edicaoId} and numero = ${part.numero} and pre_ficha_id <> ${id}`;
  if (dono) falha("numero-em-uso");
  // o nº conversa com os cartões da ficha online
  const [aprovada] = await tx`select numero from app.ficha_online where edicao_id = ${edicaoId} and pre_ficha_id = ${id}`;
  if (aprovada && aprovada.numero !== part.numero) falha("numero-online");
  const [cartao] = await tx`select id, status, pre_ficha_id::text from app.ficha_online where edicao_id = ${edicaoId} and numero = ${part.numero}`;
  if (cartao && cartao.pre_ficha_id !== String(id)) {
    if (cartao.status !== "DISPONIVEL") falha("numero-em-uso");
    await tx`delete from app.ficha_online where id = ${cartao.id}`;
  }
  await tx`update app.participacao set ${tx(part)} where edicao_id = ${edicaoId} and pre_ficha_id = ${id}`;
  return id;
}

/** Desistência: sai da edição (o nº fica livre) e fica registrada com o motivo. */
export async function desistir(tx, a, edicaoId, fichaId, motivo) {
  if (!motivo.trim()) return false;
  const [x] = await tx`select p.numero, f.nome_completo as nome, n.nome as nucleo from app.participacao p
    join app.pre_ficha f on f.id = p.pre_ficha_id left join app.nucleo n on n.id = p.nucleo_id
    where p.edicao_id = ${edicaoId} and p.pre_ficha_id = ${fichaId}`;
  if (!x || !(await retirar(tx, a, edicaoId, fichaId))) return false;
  await tx`update app.pre_ficha set status = 'desistiu' where id = ${fichaId}`;
  await tx`insert into app.desistencia (acampamento_id, edicao_id, numero, nome, nucleo, motivo)
    values (${a}, ${edicaoId}, ${x.numero}, ${x.nome}, ${x.nucleo}, ${motivo.trim().slice(0, 500)})`;
  return true;
}
