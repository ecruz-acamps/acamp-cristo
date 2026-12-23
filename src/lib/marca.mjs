const luz = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contraste = (a, b) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
export const PADRAO = { principal: "#24405e", destaque: "#e8c71d" };
const hex = (v) => /^#[0-9a-f]{6}$/.test(v);
/** O menu escreve em branco sobre a cor principal, e os botões escrevem nela sobre o destaque. */
export function conferirCores(principal, destaque) {
  if (!hex(principal) || !hex(destaque)) return "Cor inválida.";
  if (contraste(principal, "#ffffff") < 4.5) return "A cor principal está clara demais: o texto branco do menu não daria para ler.";
  if (contraste(principal, destaque) < 3) return "As duas cores são parecidas demais: o texto dos botões não daria para ler.";
  return null;
}
export const png = (b) => b.length > 8 && b.length <= 307200 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
