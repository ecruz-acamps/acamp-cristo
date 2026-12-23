// Junta banco e regras: as regras (evangelizacao.mjs) trabalham com índices numéricos no lugar dos ids.
import type postgres from "postgres";
import { calcularCotas, chaveVizinha, formarEquipes, limitesPorCarros, normalizarCidade, resolverCidade, sortearCasas, validarCasa, validarEquipe } from "./evangelizacao.mjs";

type Tx = postgres.TransactionSql;
export const SETOR = "EVANGELIZAÇÃO";
export const AVISOS: Record<string, string> = { TAMANHO: "equipe não tem 3 pessoas", SEM_CARRO: "sem carro", CIDADE_DESCONHECIDA: "há cidade não reconhecida", NAO_VIZINHAS: "cidades não são vizinhas" };

export async function carregar(tx: Tx, edicao: string) {
  const cidades = await tx`select id, nome, apelidos, vizinhas from app.cidade order by nome`;
  const indice = new Map(cidades.map((c, i) => [c.id as string, i]));
  const mapa = new Map<string, number>();
  const viz = new Set<string>();
  cidades.forEach((c, i) => {
    for (const a of [c.nome, ...c.apelidos]) mapa.set(normalizarCidade(a), i);
    for (const v of c.vizinhas) { const j = indice.get(v); if (j !== undefined) viz.add(chaveVizinha(i, j)); }
  });
  const servos = (await tx`select s.id, s.funcao, s.tem_carro, s.equipe_id, p.nome, p.celular, p.cidade
      from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${edicao} and s.status = 'ATIVO' and t.nome = ${SETOR} order by p.nome`)
    .map((s) => ({ ...s, cid: resolverCidade(s.cidade, mapa) }) as Record<string, any> & { cid: number | null });
  const casas = (await tx`select * from app.evang_casas(${edicao})`)
    .map((c) => ({ ...c, cid: resolverCidade(c.cidade, mapa) }) as Record<string, any> & { cid: number | null });
  const equipes = (await tx`select id, nome, manual from app.equipe_evang where edicao_id = ${edicao} order by criada_em`).map((e) => {
    const membros = servos.filter((s) => s.equipe_id === e.id);
    const dela = casas.filter((c) => c.equipe_id === e.id);
    const eq = { id: 0, cidades: membros.map((m) => m.cid), carros: membros.filter((m) => m.tem_carro).length };
    return { id: e.id as string, nome: e.nome as string, manual: e.manual as boolean, membros, carros: eq.carros,
      avisos: validarEquipe(membros.map((m, i) => ({ id: i, cidadeId: m.cid, temCarro: m.tem_carro })), viz).map((a) => AVISOS[a]),
      casas: dela.map((c) => ({ ...c, situacao: validarCasa(eq, c.cid) }) as Record<string, any>) };
  });
  // casas por equipe na proporção dos carros
  const aptas = equipes.filter((e) => e.membros.length && e.membros.every((m) => m.cid != null));
  const total = aptas.reduce((n, e) => n + e.casas.length, 0);
  const cotas = calcularCotas(aptas.map((e) => e.carros), total);
  const limites = limitesPorCarros(aptas.map((e) => e.carros), total);
  const comCota = equipes.map((e) => { const i = aptas.indexOf(e); return { ...e, cota: i < 0 ? 0 : cotas[i], limite: i < 0 ? 0 : limites[i] }; });
  const desconhecidas = [...new Set([...casas, ...servos].filter((x) => x.cid == null).map((x) => String(x.cidade ?? "").trim()).filter(Boolean))].sort();
  return { cidades, mapa, viz, servos, casas, equipes: comCota, desconhecidas };
}

export async function sugerir(tx: Tx, acampamento: string, edicao: string) {
  const d = await carregar(tx, edicao);
  const manuais = d.equipes.filter((e) => e.manual).map((e) => e.id);
  const livres = d.servos.filter((s) => s.funcao === "INTEGRANTE" && !manuais.includes(s.equipe_id));
  const { equipes } = formarEquipes(livres.map((s, i) => ({ id: i, cidadeId: s.cid, temCarro: s.tem_carro })), d.viz);
  await tx`delete from app.equipe_evang where edicao_id = ${edicao} and not manual`;
  let n = manuais.length;
  for (const membros of equipes) {
    const [{ id }] = await tx`insert into app.equipe_evang (acampamento_id, edicao_id, nome) values (${acampamento}, ${edicao}, ${"Equipe " + ++n}) returning id`;
    await tx`update app.servo set equipe_id = ${id} where id in ${tx(membros.map((i) => livres[i].id))}`;
  }
}

export async function sortear(tx: Tx, edicao: string, rng: () => number = Math.random) {
  const d = await carregar(tx, edicao);
  const equipes = d.equipes.filter((e) => e.membros.length);
  const fixa = (c: Record<string, any>) => { const i = equipes.findIndex((e) => e.id === c.equipe_id); return c.fixada && i >= 0 ? i : null; };
  const r = sortearCasas(equipes.map((e, i) => ({ id: i, cidades: e.membros.map((m) => m.cid), carros: e.carros })),
    d.casas.map((c, i) => ({ id: i, cidadeId: c.cid, bairro: c.bairro, fixadaEm: fixa(c) })), d.viz, rng);
  for (const [i, c] of d.casas.entries()) {
    const e = r.alocacao.get(i);
    await tx`select app.evang_casa(${edicao}, ${c.id}, ${e === undefined ? null : equipes[e].id}, ${fixa(c) !== null})`;
  }
}
