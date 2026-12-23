// Ordem dos servos no setor: função; quem já disse "sim" sobe (em ordem alfabética); depois a ordem das setas.
const FUNCOES = ["COORDENADOR", "AUXILIAR", "APOIO", "INTEGRANTE"];
export const deuSim = (s) => !!s.confirmado && s.status === "ATIVO";
export const trocaveis = (a, b) => !deuSim(a) && !deuSim(b) && a.funcao === b.funcao;
export function compararServos(a, b) {
  return FUNCOES.indexOf(a.funcao) - FUNCOES.indexOf(b.funcao)
    || Number(deuSim(b)) - Number(deuSim(a))
    || (deuSim(a) ? a.nome.localeCompare(b.nome, "pt-BR") : 0)
    || (a.ordem ?? Number.MAX_SAFE_INTEGER) - (b.ordem ?? Number.MAX_SAFE_INTEGER)
    || a.nome.localeCompare(b.nome, "pt-BR");
}
/** Nova ordem de todo o setor, ou null se não há para onde mover. */
export function moverNaOrdem(setor, id, direcao) {
  const lista = [...setor].sort(compararServos);
  const i = lista.findIndex((s) => s.id === id), j = direcao === "subir" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= lista.length || !trocaveis(lista[i], lista[j])) return null;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return lista.map((s, k) => ({ id: s.id, ordem: k + 1 }));
}
