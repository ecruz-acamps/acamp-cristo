// Para cada candidato casado, acha na mesma lista o cônjuge informado: pelo celular, se for inequívoco, ou pelo nome.
const digitos = (v) => String(v ?? "").replace(/\D/g, "");
const chave = (n) => String(n ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** A ligação é simétrica. Devolve Map id -> id do cônjuge. */
export function ligarConjuges(cands) {
  const ligacoes = new Map();
  for (const a of cands) {
    if (!a.casado) continue;
    const celular = digitos(a.conjugeCelular), nome = chave(a.conjugeNome);
    const outros = cands.filter((b) => b.id !== a.id);
    const porCelular = celular ? outros.filter((b) => digitos(b.celular) === celular) : [];
    let par = porCelular.length === 1 ? porCelular[0] : undefined;
    if (!par && nome) {
      const porNome = outros.filter((b) => chave(b.nome) === nome);
      if (porNome.length === 1) par = porNome[0];
    }
    if (par) {
      ligacoes.set(a.id, par.id);
      if (!ligacoes.has(par.id)) ligacoes.set(par.id, a.id);
    }
  }
  return ligacoes;
}
