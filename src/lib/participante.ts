// Sessão do participante (quem se inscreve). Separada do login da equipe.
import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { novoCodigo, resumo } from "./link";
import { conferirSenha, gerarHash } from "./senha.mjs";

const COOKIE = "acamp_part";
const hashFalso = gerarHash("x");
export const SENHA_MIN = 8;
export const senhaValida = (s: string) => s.length >= SENHA_MIN && s.length <= 200;
/** E-mail ou CPF (só os números), como a pessoa digitou. */
export const lerLogin = (v: string) => { const t = v.trim().toLowerCase().slice(0, 200); return t.includes("@") ? t : t.replace(/\D/g, ""); };

export async function sessaoParticipante() {
  const t = (await cookies()).get(COOKIE)?.value;
  return t ? resumo(t) : null;
}
export async function eu(slug: string) {
  const s = await sessaoParticipante();
  if (!s) return null;
  const [r] = await db()`select * from app.part_eu(${slug}, ${s})`;
  return r ? { sessao: s, ...(r as { cpf: string; email: string; senha_hash: string; ficha: string | null; acesso: string | null; status: string | null }) } : null;
}
export async function abrirSessao(slug: string, id: string) {
  const { codigo, hash } = novoCodigo();
  await db()`select app.part_sessao_criar(${hash}, ${id})`;
  (await cookies()).set(COOKIE, codigo, { httpOnly: true, sameSite: "lax", path: `/${slug}`, maxAge: 43200, secure: process.env.COOKIE_INSEGURO !== "1" });
}
export async function entrarParticipante(slug: string, login: string, senha: string) {
  const chave = `part:${slug}:${login}`;
  const [{ bloqueado }] = await db()`select * from app.login_buscar(${chave})`;
  if (bloqueado) return false;
  const [p] = await db()`select * from app.part_login(${slug}, ${login})`;
  const ok = await conferirSenha(senha, p?.senha_hash ?? (await hashFalso));
  if (!ok || !p) {
    await db()`select app.login_falhou(${chave})`;
    return false;
  }
  await abrirSessao(slug, p.id);
  return true;
}
export async function sairParticipante(slug: string) {
  const s = await sessaoParticipante();
  if (s) await db()`select app.part_sair(${s})`;
  (await cookies()).set(COOKIE, "", { path: `/${slug}`, maxAge: 0 });
}
