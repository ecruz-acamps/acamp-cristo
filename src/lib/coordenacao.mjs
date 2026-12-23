// Quem já foi coordenador, auxiliar ou apoio: (1) da missão e (2) dos demais setores.
export const SETOR_MISSAO = "COORDENADORES DA MISSÃO";
export const FUNCOES = ["COORDENADOR", "AUXILIAR", "APOIO"];
export const rotulo = (f) => ({ COORDENADOR: "Coordenador", AUXILIAR: "Auxiliar", APOIO: "Apoio" })[f] ?? f;
const chave = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function agrupar(partes) {
  const mapa = new Map();
  for (const p of partes) {
    const l = mapa.get(p.pessoaId) ?? { pessoaId: p.pessoaId, nome: p.nome, total: 0, porFuncao: { COORDENADOR: 0, AUXILIAR: 0, APOIO: 0 }, vezes: [] };
    l.total++;
    l.porFuncao[p.funcao]++;
    l.vezes.push({ missao: p.missao, setor: p.setor, funcao: p.funcao });
    mapa.set(p.pessoaId, l);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** partes já vêm da mais antiga para a mais recente. */
export function montar(partes, f = {}) {
  const q = chave(f.q?.trim() ?? "").split(/\s+/);
  const ok = partes.filter((p) => FUNCOES.includes(p.funcao) && (!f.tipo || p.tipo === f.tipo) && (!f.funcao || p.funcao === f.funcao)
    && q.every((t) => chave(p.nome).includes(t)));
  return {
    missao: f.setor && f.setor !== SETOR_MISSAO ? [] : agrupar(ok.filter((p) => p.setor === SETOR_MISSAO)),
    setores: f.setor === SETOR_MISSAO ? [] : agrupar(ok.filter((p) => p.setor !== SETOR_MISSAO && (!f.setor || p.setor === f.setor))),
  };
}
