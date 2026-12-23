/** "rodando" sem nada novo no registro por 30 min = o servidor parou no meio. */
export function estadoEfetivo(estado, idadeLogMs) {
  if (estado === "rodando") return idadeLogMs > 30 * 60_000 ? "falhou" : "rodando";
  return estado === "concluido" || estado === "falhou" ? estado : "parado";
}
