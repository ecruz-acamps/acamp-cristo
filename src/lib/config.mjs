// Configurações feitas pela tela. Valem sobre o .env e são aplicadas em process.env, que é de onde o resto do sistema lê.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export const CHAVES = ["URL_PUBLICA", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_DOMINIO", "ENTRA_TENANT_ID",
  "ENTRA_CLIENT_ID", "ENTRA_CLIENT_SECRET", "SSO_OBRIGATORIO_ADMIN", "CONTA_EMERGENCIA", "SMTP_HOST", "SMTP_PORT",
  "SMTP_USER", "SMTP_SENHA", "SMTP_DE", "GEMINI_API_KEY", "GEMINI_MODELO"];
export const SEGREDOS = ["GOOGLE_CLIENT_SECRET", "ENTRA_CLIENT_SECRET", "SMTP_SENHA", "GEMINI_API_KEY"];

// derivada da senha do banco, que só existe no .env: um backup do banco, sozinho, não revela os segredos
const chave = (env) => Buffer.from(hkdfSync("sha256", new URL(env.DATABASE_URL).password || "sem-senha", "acamp-cristo", "config", 32));

export function cifrar(texto, env = process.env) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", chave(env), iv);
  const corpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString("base64");
}

export function decifrar(guardado, env = process.env) {
  try {
    const b = Buffer.from(guardado, "base64"), d = createDecipheriv("aes-256-gcm", chave(env), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null; // senha do banco trocada: o segredo precisa ser informado de novo
  }
}

/** O que veio do .env, guardado antes da primeira sobreposição. */
export const doEnv = () => (globalThis.__doEnv ??= Object.fromEntries(CHAVES.map((k) => [k, process.env[k] ?? ""])));

export function aplicar(linhas, env = process.env, base = doEnv()) {
  const banco = new Map(linhas.map((l) => [l.chave, SEGREDOS.includes(l.chave) ? decifrar(l.valor, env) : l.valor]));
  for (const k of CHAVES) env[k] = banco.get(k) ?? base[k] ?? "";
}

export async function carregarConfig(sql) {
  doEnv();
  aplicar(await sql`select * from app.config_ler()`);
}
