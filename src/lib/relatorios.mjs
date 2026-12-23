// Contas dos relatórios, sem banco.
const TAMANHOS = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"];
export const SEM = "sem tamanho";

// Conta camisetas na ordem usual; tamanhos fora da lista vêm depois e "sem tamanho" por último.
export function camisetas(lista) {
  const m = new Map();
  for (const x of lista) { const t = x || SEM; m.set(t, (m.get(t) ?? 0) + 1); }
  const ordem = [...TAMANHOS, ...[...m.keys()].filter((t) => !TAMANHOS.includes(t) && t !== SEM).sort(), SEM];
  return ordem.filter((t) => m.has(t)).map((t) => [t, m.get(t)]);
}

// Agrupa sem diferenciar maiúsculas e acentos; mostra a primeira grafia encontrada.
export function cidades(campistas, servos) {
  const m = new Map();
  const somar = (texto, campo) => {
    const nome = String(texto ?? "").trim() || "não informada";
    const k = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
    if (!m.has(k)) m.set(k, { nome, campistas: 0, servos: 0 });
    m.get(k)[campo]++;
  };
  campistas.forEach((c) => somar(c, "campistas"));
  servos.forEach((c) => somar(c, "servos"));
  return [...m.values()].sort((a, b) => b.campistas + b.servos - a.campistas - a.servos || a.nome.localeCompare(b.nome, "pt-BR"));
}

// Quem já foi coordenador, auxiliar ou apoio. As linhas chegam da edição mais antiga para a mais nova.
export function coordenacao(linhas) {
  const m = new Map();
  for (const l of linhas) {
    if (!m.has(l.pessoa_id)) m.set(l.pessoa_id, { id: l.pessoa_id, nome: l.nome, vezes: [] });
    m.get(l.pessoa_id).vezes.push(`${l.edicao} · ${l.funcao.toLowerCase()} · ${l.setor}`);
  }
  return [...m.values()].sort((a, b) => b.vezes.length - a.vezes.length || a.nome.localeCompare(b.nome, "pt-BR"));
}
