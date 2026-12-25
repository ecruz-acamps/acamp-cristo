import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db, noContexto } from "./db";
import { conferirSenha, gerarHash } from "./senha.mjs";
import { exigeExterno } from "./sso.mjs";
import { pode } from "./permissoes.mjs";
import { conferirCodigo, gerarReservas, gerarSegredo, resumoReserva } from "./totp.mjs";

const COOKIE = "sessao";
const resumo = (t: string) => createHash("sha256").update(t).digest("hex");
const hashFalso = gerarHash("conta-inexistente"); // iguala o tempo de resposta

export async function entrar(email: string, senha: string, digitado = ""): Promise<"ok" | "externo" | "erro"> {
  const [c] = await db()`select * from app.login_buscar(${email})`;
  if (c.bloqueado) return "erro";
  const ok = await conferirSenha(senha, c.senha_hash ?? (await hashFalso));
  if (!ok || !c.id || !(await segundaEtapa(email, digitado))) {
    await db()`select app.login_falhou(${email})`;
    return "erro";
  }
  // só avisa depois da senha certa, para não revelar quem é administrador
  const [a] = await db()`select app.conta_administra(${c.id}) as sim`;
  if (exigeExterno(email, a.sim as boolean)) return "externo";
  const token = randomBytes(32).toString("base64url");
  await db()`select app.sessao_criar(${resumo(token)}, ${c.id})`;
  await gravarCookie(token);
  return "ok";
}

/** Depois de o provedor confirmar quem é a pessoa. As duas etapas, aqui, são as do provedor. */
export async function entrarExterno(provedor: string, sujeito: string, email: string) {
  const token = randomBytes(32).toString("base64url");
  const [r] = await db()`select app.externo_entrar(${provedor}, ${sujeito}, ${email}, ${resumo(token)}) as conta`;
  if (!r.conta) return false;
  await gravarCookie(token);
  return true;
}

async function gravarCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 43200,
    secure: process.env.COOKIE_INSEGURO !== "1",
  });
}

/** Senha certa não basta para quem ligou as duas etapas. Aceita o código do aplicativo ou um de reserva. */
async function segundaEtapa(email: string, digitado: string) {
  const [t] = await db()`select * from app.totp_buscar(${email})`;
  if (!t) return true;
  const passo = conferirCodigo(t.segredo, digitado);
  const [r] = passo !== null
    ? await db()`select app.totp_usar(${t.conta_id}, ${passo}) as ok`
    : await db()`select app.totp_reserva_usar(${t.conta_id}, ${resumoReserva(digitado)}) as ok`;
  return r.ok as boolean;
}

export async function estadoDuasEtapas() {
  const s = await sessao();
  const [e] = await db()`select * from app.totp_estado(${s.hash})`;
  return { email: s.email, ativo: e.ativo as boolean, pendente: e.pendente as string | null, reservas: e.reservas as number };
}

/** Passos da ativação e desativação; todos pedem a senha ou o código de novo. */
export async function duasEtapas(passo: "preparar" | "ativar" | "desativar", senha: string, digitado: string):
  Promise<{ erro?: string; reservas?: string[] }> {
  const s = await sessao();
  if (s.trocar) redirect("/conta");
  const [c] = await db()`select * from app.login_buscar(${s.email})`;
  if (c.bloqueado) return { erro: "Muitas tentativas. Aguarde 15 minutos." };
  const errou = async (erro: string) => { await db()`select app.login_falhou(${s.email})`; return { erro }; };
  if (passo !== "ativar" && !(await conferirSenha(senha, c.senha_hash))) return errou("Senha incorreta.");
  if (passo === "preparar") {
    await db()`select app.totp_preparar(${s.hash}, ${gerarSegredo()})`;
    return {};
  }
  if (passo === "desativar") {
    if (!(await segundaEtapa(s.email, digitado))) return errou("Código incorreto ou já usado.");
    await db()`select app.totp_desativar(${s.hash})`;
    return {};
  }
  const [e] = await db()`select * from app.totp_estado(${s.hash})`;
  const usado = e.pendente ? conferirCodigo(e.pendente, digitado) : null;
  if (usado === null) return errou("Código incorreto. Confira a hora do celular.");
  const reservas = gerarReservas();
  await db()`select app.totp_ativar(${s.hash}, ${usado}, ${reservas.map(resumoReserva)})`;
  return { reservas };
}

/** Para mudanças sensíveis: pede de novo a senha (e o código, se usar duas etapas) de quem está logado. */
export async function confirmarIdentidade(senha: string, digitado: string) {
  const s = await sessao();
  if (s.trocar) return false;
  const [c] = await db()`select * from app.login_buscar(${s.email})`;
  if (c.bloqueado) return false;
  if ((await conferirSenha(senha, c.senha_hash)) && (await segundaEtapa(s.email, digitado))) return true;
  await db()`select app.login_falhou(${s.email})`;
  return false;
}

export async function sair() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db()`select app.sessao_encerrar(${resumo(t)})`;
  jar.delete(COOKIE);
}

async function sessao() {
  const t = (await cookies()).get(COOKIE)?.value;
  const [r] = t ? await db()`select * from app.sessao_dados(${resumo(t)})` : [];
  if (!r) redirect("/login");
  return { hash: resumo(t!), id: r.conta_id as string, email: r.email as string, trocar: r.trocar as boolean };
}

/** Quem está com senha provisória só consegue chegar à tela de senha. */
export async function exigirConta(): Promise<string> {
  const s = await sessao();
  if (s.trocar) redirect("/conta");
  return s.id;
}

export async function contaDaSessao() {
  const { email, trocar } = await sessao();
  return { email, trocar };
}

export async function trocarSenha(atual: string, nova: string): Promise<"ok" | "atual" | "curta" | "igual"> {
  const s = await sessao();
  if (nova.length < 10 || nova.length > 200) return "curta";
  if (nova === atual) return "igual";
  const [c] = await db()`select * from app.login_buscar(${s.email})`;
  if (c.bloqueado || !(await conferirSenha(atual, c.senha_hash))) {
    await db()`select app.login_falhou(${s.email})`;
    return "atual";
  }
  await db()`select app.senha_trocar(${s.hash}, ${await gerarHash(nova)})`;
  return "ok";
}

export async function meusAcampamentos(contaId: string) {
  return noContexto(contaId, "", (tx) => tx<{ id: string; slug: string; nome: string }[]>`select * from app.meus_acampamentos()`);
}

export async function souPlataforma(contaId: string) {
  const [r] = await noContexto(contaId, "", (tx) => tx`select app.sou_plataforma() as sim`);
  return r.sim as boolean;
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

/** Para o menu: não redireciona (as páginas públicas usam o mesmo layout). */
export async function acessoSeLogado(slug: string) {
  const t = (await cookies()).get(COOKIE)?.value;
  const [s] = t ? await db()`select * from app.sessao_dados(${resumo(t)})` : [];
  if (!s || s.trocar) return null;
  const acampamento = (await meusAcampamentos(s.conta_id)).find((a) => a.slug === slug);
  if (!acampamento) return null;
  const linhas = await noContexto(s.conta_id, acampamento.id, (tx) => tx`
    select distinct unnest(pf.permissoes) as p from app.pessoa pe
    join app.pessoa_perfil pp on pp.pessoa_id = pe.id
    join app.perfil pf on pf.id = pp.perfil_id
    where pe.conta_id = ${s.conta_id}`);
  const edicoes = await noContexto(s.conta_id, acampamento.id, (tx) => tx<{ id: string; nome: string }[]>`
    select e.id, e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade
    order by (e.encerrada_em is not null), e.ordem nulls first, m.ordem, e.numero desc`);
  return { nome: acampamento.nome, usuario: s.email as string, permissoes: linhas.map((l) => l.p as string), edicoes: [...edicoes] };
}
