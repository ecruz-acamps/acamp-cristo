/** Núcleo pequeno: até 8 fichas na edição (dá para pôr uma em cada tribo). É recomendação, não trava. */
export const NUCLEO_PEQUENO_ATE = 8;
export function nucleosPequenos(pessoas) {
  const n = new Map();
  for (const p of pessoas) if (p.nucleo) n.set(p.nucleo, (n.get(p.nucleo) ?? 0) + 1);
  return new Map([...n].filter(([, q]) => q <= NUCLEO_PEQUENO_ATE));
}

// Distribui quem está sem tribo equilibrando sexo, quantidade e idade, sem furar as travas.
// pessoas: [{ id, sexo, idade, peso, altura, tribo }] · separados: [[idA, idB]] · vetadas: { id: [tribos] }
export function sortear({ pessoas, tribos, separados = [], vetadas = {} }, rng = Math.random) {
  const embaralhar = (l) => {
    const a = [...l];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
  const pares = new Map();
  for (const [a, b] of separados) for (const [x, y] of [[a, b], [b, a]]) pares.set(x, [...(pares.get(x) ?? []), y]);
  const grupos = new Map(embaralhar(tribos).map((t) => [t, pessoas.filter((p) => p.tribo === t)]));
  // quem não informou o dado não entra na média dele
  const valores = (l, k) => l.map((x) => x[k]).filter((v) => v != null);
  const geral = Object.fromEntries(["idade", "peso", "altura"].map((k) => [k, media(valores(pessoas, k))]));
  const desvio = (l) => Object.entries(geral).reduce((s, [k, g]) => s + (valores(l, k).length ? Math.abs(media(valores(l, k)) - g) : 0), 0);
  const peso = (p) => (pares.get(p.id)?.length ?? 0) + (vetadas[p.id]?.length ?? 0);
  // quem tem mais travas é colocado primeiro; o resto alterna os sexos
  const livres = embaralhar(pessoas.filter((p) => !p.tribo));
  const presos = livres.filter((p) => peso(p)).sort((a, b) => peso(b) - peso(a));
  const porSexo = Object.values(Object.groupBy(livres.filter((p) => !peso(p)), (p) => p.sexo ?? "outro"));
  const ordem = [...presos];
  for (let i = 0; porSexo.some((l) => i < l.length); i++) for (const l of porSexo) if (l[i]) ordem.push(l[i]);

  const pequenos = nucleosPequenos(pessoas);
  const alocacoes = {}, pendentes = [];
  for (const p of ordem) {
    const nota = ([, m]) => [m.filter((x) => x.sexo === p.sexo).length, m.length,
      desvio([...m, p])];
    const opcoes = [...grupos]
      .filter(([t, m]) => !vetadas[p.id]?.includes(t) && !m.some((x) => pares.get(p.id)?.includes(x.id)))
      .sort((a, b) => { const x = nota(a), y = nota(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
    if (!opcoes.length) { pendentes.push(p.id); continue; }
    // prefere não juntar núcleo pequeno, sem desequilibrar o sexo em mais de uma pessoa
    const repete = ([, m]) => pequenos.has(p.nucleo) && m.some((x) => x.nucleo === p.nucleo);
    const mesmos = ([, m]) => m.filter((x) => x.sexo === p.sexo).length;
    const melhor = repete(opcoes[0]) ? opcoes.find((o) => !repete(o) && mesmos(o) <= mesmos(opcoes[0]) + 1) ?? opcoes[0] : opcoes[0];
    melhor[1].push(p);
    alocacoes[p.id] = melhor[0];
  }
  return { alocacoes, pendentes };
}
