export const FORMAS = ["DINHEIRO", "PIX", "DÉBITO", "ISENTO", "PAGO OUTRA MISSAO"];

// Quanto o servo deve pagar. O valor digitado vale no lugar da regra.
//  CONDUÇÃO/PREGADOR: isento · EVANGELIZAÇÃO: reduzido · LÍDERES integrante: reduzido · demais: padrão
export function valorServo(s, edicao) {
  if (s.valor != null) return Number(s.valor);
  if (s.forma === "ISENTO" || s.setor === "CONDUÇÃO/PREGADOR") return 0;
  if (s.setor === "EVANGELIZAÇÃO" || (s.setor === "LÍDERES" && s.funcao === "INTEGRANTE")) return Number(edicao.valor_externa);
  return Number(edicao.valor_interna);
}

// "PAGO OUTRA MISSAO" quita o servo, mas não entra no arrecadado desta edição.
export function resumo(servos, edicao) {
  const r = { esperado: 0, arrecadado: 0, pagaram: 0, devem: 0, semForma: 0, porForma: {} };
  for (const s of servos) {
    const valor = valorServo(s, edicao);
    if (s.forma === "PAGO OUTRA MISSAO") { r.pagaram++; continue; }
    if (!valor) continue;
    r.esperado += valor;
    if (!s.pago) { r.devem++; continue; }
    r.pagaram++;
    r.arrecadado += valor;
    if (!s.forma) r.semForma++;
    else r.porForma[s.forma] = (r.porForma[s.forma] ?? 0) + valor;
  }
  return r;
}
