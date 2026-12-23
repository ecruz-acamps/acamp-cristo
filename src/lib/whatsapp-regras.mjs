// Regras puras do WhatsApp (Orkesio) e dos comprovantes, trazidas do sistema antigo de fichas online.
import { createHmac, timingSafeEqual } from "node:crypto";

export function numeroWhatsapp(celular) {
  const d = String(celular ?? "").replace(/\D/g, "");
  const local = d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
  return /^[1-9][1-9](9\d{8}|[6-9]\d{7})$/.test(local) ? `55${local}` : null;
}

// Só contas da própria Orkesio: cada acampamento configura a sua, e o servidor não chama endereços quaisquer.
export function lerEnderecoOrkesio(bruto) {
  const t = String(bruto ?? "").trim().toLowerCase().replace(/^https:\/\//, "").replace(/\/.*$/, "");
  const sub = t.replace(/\.orkesio\.dev$/, "");
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(sub) ? `https://${sub}.orkesio.dev` : null;
}
export const lerInboxId = (bruto) => (/^[A-Za-z0-9_.:@-]{1,120}$/.test(String(bruto ?? "").trim()) ? String(bruto).trim() : null);

export function erroDaOrkesio(status, corpo) {
  const c = corpo && typeof corpo === "object" ? corpo : {};
  const codigo = typeof c.error === "string" ? c.error : "";
  const msg = typeof c.message === "string" ? c.message.trim().slice(0, 200) : "";
  if (status === 401 || codigo === "unauthorized") return "Token recusado pela Orkesio. Confira o endereço da conta e o token.";
  if (codigo === "forbidden" || (codigo === "invalid_request" && c.field === "inboxid")) return "O token não abre essa inbox. Confira o ID da inbox.";
  if (codigo === "disconnected" || codigo === "inbox_not_paired") return "A inbox não está conectada ao WhatsApp. Conecte pelo painel da Orkesio.";
  if (status === 429 || codigo === "rate_limited") return "A Orkesio pediu para esperar (muitas mensagens).";
  if (codigo === "invalid_request" && c.field === "to") return "Celular inválido para o WhatsApp.";
  return `A Orkesio respondeu ${status}${codigo ? ` (${codigo})` : ""}${msg ? `: ${msg}` : "."}`;
}

// ---------- mensagens ----------
export const MENSAGENS = {
  confirmacao: { titulo: "Ficha aprovada (para a pessoa)", campos: ["primeiro_nome", "nome", "missao", "acampamento"],
    padrao: "Paz e bem, {primeiro_nome}! 🙏\n\nAqui é do *{acampamento}*.\nCom muita alegria, confirmamos a sua inscrição no *{missao}*! Sua ficha foi recebida e conferida pelo seu núcleo.\n\nDesde já estamos rezando por você e preparando tudo com muito carinho para este encontro com Deus.\n\nQue Deus o abençoe. Até breve!" },
  devolucao: { titulo: "Ficha devolvida (para a pessoa)", campos: ["primeiro_nome", "nome", "missao", "motivo", "link", "acampamento"],
    padrao: "Paz e bem, {primeiro_nome}! 🙏\n\nA sua ficha do *{missao}* precisa de uma correção:\n{motivo}\n\nEntre de novo com o número e a contra-senha do cartão: {link}" },
  preenchida: { titulo: "Ficha preenchida (para o núcleo)", campos: ["numero", "nome", "nucleo", "missao", "link"],
    padrao: "Paz e bem! 📝\n\nA ficha nº *{numero}* ({nome}) do núcleo *{nucleo}*, no *{missao}*, está preenchida.\n\nConfira e aprove: {link}" },
  corrigida: { titulo: "Ficha corrigida (para o núcleo)", campos: ["numero", "nome", "nucleo", "missao", "link"],
    padrao: "Paz e bem! 📝\n\nA ficha nº *{numero}* ({nome}) do núcleo *{nucleo}*, no *{missao}*, foi corrigida e enviada de novo.\n\nConfira e aprove: {link}" },
  // sem nome de propósito: a pré-ficha é pública e o texto digitado lá não pode sair pelo WhatsApp do acampamento
  acompanhamento: { titulo: "Pré-ficha recebida (link de acompanhamento)", campos: ["acampamento", "link"],
    padrao: "Paz e bem! 🙏\n\nAqui é do *{acampamento}*. Recebemos a sua pré-ficha.\n\nAcompanhe o andamento por este link (guarde-o): {link}\n\nSe não foi você, desconsidere esta mensagem." },
};
export const aplicarModelo = (modelo, valores) => modelo.replace(/\{([a-z_]+)\}/g, (todo, c) => (c in valores ? String(valores[c] ?? "") : todo));
export const modeloDe = (modelos, tipo) => modelos?.[tipo]?.trim() || MENSAGENS[tipo].padrao;

// ---------- comprovantes ----------
export const TAMANHO_MAXIMO_COMPROVANTE = 8 * 1024 * 1024;

export function assinaturaValida(segredo, h, corpo, agora = Date.now()) {
  if (!segredo?.startsWith("whsec_") || !h.id || !/^\d{1,12}$/.test(h.timestamp ?? "")) return false;
  if (Math.abs(agora / 1000 - Number(h.timestamp)) > 300) return false;
  const esperada = createHmac("sha256", Buffer.from(segredo.slice(6), "base64")).update(`${h.id}.${h.timestamp}.${corpo}`).digest();
  return (h.assinatura ?? "").split(" ").some((s) => {
    const r = s.startsWith("v1,") ? Buffer.from(s.slice(3), "base64") : null;
    return !!r && r.length === esperada.length && timingSafeEqual(r, esperada);
  });
}
export function telefoneDoRemetente(m) {
  const d = String(m?.author?.phone || (m?.chat_id?.endsWith("@s.whatsapp.net") ? m.chat_id.split("@")[0] : "")).replace(/\D/g, "");
  return /^55\d{10,11}$/.test(d) ? d : null;
}
export function celularesPossiveis(telefone55) {
  const local = telefone55.replace(/^55/, ""), ddd = local.slice(0, 2), resto = local.slice(2);
  if (resto.length === 9 && resto.startsWith("9")) return [local, ddd + resto.slice(1)];
  if (resto.length === 8 && /^[6-9]/.test(resto)) return [local, `${ddd}9${resto}`];
  return [local];
}
// "ficha 12", "nº 012", "#12" ou só o número; outros números do texto (valor, telefone) não contam
export function numeroInformado(texto) {
  const t = String(texto ?? "").trim();
  const n = Number((t.match(/^(?:n[º°o.]?\s*)?(\d{1,4})$/i) ?? t.match(/(?:ficha|n[º°]|n\.|n[uú]mero|#)\s*(?:n[º°o.]?\s*)?(\d{1,4})\b/i))?.[1]);
  return n > 0 ? n : null;
}
export function ehArquivo(tipo, mime) {
  const m = String(mime ?? "").toLowerCase();
  if (tipo === "image") return m === "" || m.startsWith("image/");
  return tipo === "document" && (m === "application/pdf" || m.startsWith("image/"));
}
const normalizar = (s) => String(s).replace(/[º°]/g, "o").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
// mesmo nº em duas edições abertas: vale a citada no texto; senão, a do celular de quem mandou
export function escolherFicha(candidatas, texto, celulares) {
  if (candidatas.length <= 1) return candidatas[0] ?? null;
  const pelaEdicao = candidatas.filter((c) => normalizar(texto).includes(normalizar(c.edicao)));
  if (pelaEdicao.length === 1) return pelaEdicao[0];
  const peloCelular = candidatas.filter((c) => celulares.includes(c.celular));
  return peloCelular.length === 1 ? peloCelular[0] : null;
}
export function tipoDoArquivo(b) {
  const ini = (bytes, de = 0) => bytes.every((x, i) => b[de + i] === x);
  if (ini([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (ini([0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (ini([0x52, 0x49, 0x46, 0x46]) && ini([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return ini([0x25, 0x50, 0x44, 0x46]) ? "application/pdf" : null;
}
export const textoDoBotao = (numero, edicao) => `Comprovante da ficha nº ${numero} (${edicao})`;
export const nnn = (n) => String(n).padStart(3, "0");
