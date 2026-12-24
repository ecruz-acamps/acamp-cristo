/** "Nunca serviram": quem foi campista e nunca serviu (serviu = ATIVO numa missão encerrada). A pessoa é a ligada à
 * ficha, ou a de mesmo CPF ou, sem CPF dos dois lados, a de mesmo nome. */
const chave = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const cpfDe = (s) => { const d = String(s ?? "").replace(/\D/g, ""); return d.length === 11 ? d : ""; };

export function nuncaServiram(campistas, pessoas, servicos) {
  const porFicha = new Map(), porCpf = new Map(), porNome = new Map(), historico = new Map();
  const juntar = (m, k, v) => k && m.set(k, [...(m.get(k) ?? []), v]);
  for (const p of pessoas) {
    juntar(porFicha, p.pre_ficha_id && String(p.pre_ficha_id), p);
    juntar(porCpf, cpfDe(p.cpf), p);
    juntar(porNome, chave(p.nome), p);
  }
  for (const s of servicos) juntar(historico, s.pessoa_id, s);
  const resultado = [];
  for (const c of campistas) {
    const cpf = cpfDe(c.cpf);
    const achadas = [...new Set([
      ...(porFicha.get(String(c.ficha)) ?? []),
      ...(porCpf.get(cpf) ?? []),
      ...(porNome.get(chave(c.nome)) ?? []).filter((p) => !cpf || !cpfDe(p.cpf)),
    ])];
    const s = achadas.flatMap((p) => historico.get(p.id) ?? []);
    if (s.some((x) => x.status === "ATIVO" && x.encerrada)) continue;
    const missoes = (f) => [...new Set(s.filter(f).map((x) => x.missao))];
    const recusou = missoes((x) => x.status === "RECUSOU");
    const desistiu = missoes((x) => x.status === "DESISTIU");
    const servindo = missoes((x) => x.status === "ATIVO" && !x.encerrada);
    resultado.push({ ...c, pessoa: achadas[0] ?? null, recusou, desistiu, servindo,
      chamado: recusou.length + desistiu.length + servindo.length > 0 });
  }
  return resultado;
}
