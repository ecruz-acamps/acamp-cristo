import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db, noContexto } from "./db";
import { conferirSenha, gerarHash } from "./senha.mjs";
import { pode } from "./permissoes.mjs";

const COOKIE = "sessao";
const resumo = (t: string) => createHash("sha256").update(t).digest("hex");
const hashFalso = gerarHash("conta-inexistente"); // iguala o tempo de resposta

export async function entrar(email: string, senha: string) {
  const [c] = await db()`select * from app.login_buscar(${email})`;
  if (c.bloqueado) return false;
  const ok = await conferirSenha(senha, c.senha_hash ?? (await hashFalso));
  if (!ok || !c.id) {
    await db()`select app.login_falhou(${email})`;
    return false;
  }
  const token = randomBytes(32).toString("base64url");
  await db()`select app.sessao_criar(${resumo(token)}, ${c.id})`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 43200,
    secure: process.env.COOKIE_INSEGURO !== "1",
  });
  return true;
}

export async function sair() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db()`select app.sessao_encerrar(${resumo(t)})`;
  jar.delete(COOKIE);
}

export async function exigirConta(): Promise<string> {
  const t = (await cookies()).get(COOKIE)?.value;
  const [r] = t ? await db()`select app.sessao_conta(${resumo(t)}) as id` : [];
  if (!r?.id) redirect("/login");
  return r.id;
}

export async function meusAcampamentos(contaId: string) {
  return noContexto(contaId, "", (tx) => tx<{ id: string; slug: string; nome: string }[]>`select * from app.meus_acampamentos()`);
}

/** Confere sessão, vínculo com o acampamento e (opcional) permissão. Usar em TODA página e ação. */
export async function exigirAcesso(slug: string, permissao?: string | string[]) {
  const contaId = await exigirConta();
  const acampamento = (await meusAcampamentos(contaId)).find((a) => a.slug === slug);
  if (!acampamento) notFound();
  const linhas = await noContexto(contaId, acampamento.id, (tx) => tx`
    select distinct unnest(pf.permissoes) as p from app.pessoa pe
    join app.pessoa_perfil pp on pp.pessoa_id = pe.id
    join app.perfil pf on pf.id = pp.perfil_id
    where pe.conta_id = ${contaId}`);
  const permissoes = linhas.map((l) => l.p as string);
  if (permissao && ![permissao].flat().some((x) => pode(permissoes, x))) notFound();
  return { contaId, acampamento, permissoes };
}
