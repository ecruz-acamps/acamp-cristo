// Código de 6 dígitos a cada 30 s (RFC 6238, SHA-1), o que os aplicativos autenticadores usam.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const gerarSegredo = () => [...randomBytes(32)].map((b) => A[b % 32]).join("");

function bytes(base32) {
  const saida = [];
  let bits = 0, valor = 0;
  for (const c of base32) {
    valor = ((valor << 5) | A.indexOf(c)) & 0xfff;
    bits += 5;
    if (bits >= 8) saida.push((valor >>> (bits -= 8)) & 0xff);
  }
  return Buffer.from(saida);
}

export function codigo(segredo, passo) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(passo));
  const h = createHmac("sha1", bytes(segredo)).update(contador).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Passo aceito (aceita 30 s de relógio atrasado ou adiantado) ou null. */
export function conferirCodigo(segredo, digitado, agora = Date.now()) {
  const d = String(digitado).replace(/\s/g, "");
  if (!/^\d{6}$/.test(d)) return null;
  const atual = Math.floor(agora / 30_000);
  for (const passo of [atual, atual - 1, atual + 1])
    if (timingSafeEqual(Buffer.from(codigo(segredo, passo)), Buffer.from(d))) return passo;
  return null;
}

export const gerarReservas = () => Array.from({ length: 8 }, () => randomBytes(5).toString("hex").replace(/(.{5})/, "$1-"));
export const resumoReserva = (c) => createHash("sha256").update(String(c).toLowerCase().replace(/[^0-9a-f]/g, "")).digest("hex");
export const endereco = (email, segredo) =>
  `otpauth://totp/${encodeURIComponent("Acamp Cristo:" + email)}?secret=${segredo}&issuer=${encodeURIComponent("Acamp Cristo")}`;
