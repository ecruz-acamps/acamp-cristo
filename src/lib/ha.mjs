// Pedido da tela de alta disponibilidade para o servidor. O servidor (scripts/ha/acamp-ha) valida tudo de novo.

const ip = (v) => /^(\d{1,3}\.){3}\d{1,3}$/.test(v) && v.split(".").every((o) => Number(o) <= 255);
const nome = (v) => /^[^"'\\$`\p{Cc}]{1,40}$/u.test(v);
const chave = (v) => /^ssh-ed25519 [A-Za-z0-9+/]{60,80}=*( [A-Za-z0-9@._-]{1,80})?$/.test(v);

/** Devolve { texto } com as linhas chave=valor do pedido, ou { erro }. */
export function montarPedido(acao, campos = {}) {
  if (acao === "alternar" || acao === "desativar") return { texto: `acao=${acao}\n` };
  if (acao !== "configurar") return { erro: "Pedido desconhecido." };
  const c = Object.fromEntries(["outro_ip", "este_nome", "outro_nome", "chave_outro"].map((k) => [k, String(campos[k] ?? "").trim()]));
  if (!ip(c.outro_ip)) return { erro: "IP do outro servidor inválido (o IP dele na VPN, ex.: 10.0.0.2)." };
  if (!nome(c.este_nome) || !nome(c.outro_nome)) return { erro: "Nomes: de 1 a 40 caracteres, sem aspas, barra invertida, $ ou crase." };
  if (c.este_nome === c.outro_nome) return { erro: "Os dois servidores precisam de nomes diferentes." };
  if (!chave(c.chave_outro)) return { erro: "Chave do outro servidor inválida: cole a linha inteira (ssh-ed25519 …)." };
  return { texto: `acao=configurar\n${Object.entries(c).map(([k, v]) => `${k}=${v}`).join("\n")}\n` };
}

/** Resultado do último pedido: primeira linha ok|erro, depois a mensagem. */
export function lerResultado(texto) {
  const [situacao, ...resto] = String(texto).split("\n");
  if (situacao !== "ok" && situacao !== "erro") return null;
  return { ok: situacao === "ok", mensagem: resto.filter(Boolean).join(" ") };
}

export function lerEstado(texto) {
  try {
    const e = JSON.parse(texto);
    return e && typeof e === "object" ? e : null;
  } catch {
    return null;
  }
}
