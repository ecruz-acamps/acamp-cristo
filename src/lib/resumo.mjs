const chave = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Agrupa a fila por cidade e bairro, contando por modalidade. */
export function resumirPorCidade(linhas) {
  const cidades = new Map(), total = { total: 0 };
  const somar = (g, m) => { g.total = (g.total ?? 0) + 1; g[m] = (g[m] ?? 0) + 1; };
  for (const l of linhas) {
    const k = `${l.uf}|${chave(l.cidade)}`;
    const c = cidades.get(k) ?? { nome: `${l.cidade}/${l.uf}`, total: 0, bairros: new Map() };
    const bk = chave(l.bairro);
    const b = c.bairros.get(bk) ?? { nome: l.bairro || "(bairro não informado)", total: 0 };
    for (const g of [c, b, total]) somar(g, l.modalidade);
    c.bairros.set(bk, b); cidades.set(k, c);
  }
  const ordenar = (a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR");
  return { total, cidades: [...cidades.values()].sort(ordenar).map((c) => ({ ...c, bairros: [...c.bairros.values()].sort(ordenar) })) };
}
