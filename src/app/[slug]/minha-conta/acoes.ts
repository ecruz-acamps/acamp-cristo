"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/lib/db";
import { chavesValidas, endpointValido } from "@/lib/avisos.mjs";
import { atualizarContato } from "@/lib/acompanhamento";
import { emailLigado, enviarEmail, urlPublica } from "@/lib/email.mjs";
import { cpfValido } from "@/lib/ficha-online.mjs";
import { limparJpeg } from "@/lib/foto.mjs";
import { novoCodigo, resumo } from "@/lib/link";
import { abrirSessao, entrarParticipante, eu, lerLogin, sairParticipante, senhaValida } from "@/lib/participante";
import { conferirSenha, gerarHash } from "@/lib/senha.mjs";

const t = (d: FormData, k: string) => String(d.get(k) ?? "");
const ir = (slug: string, q = ""): never => redirect(`/${slug}/minha-conta${q}`);
const ip = async () => (await headers()).get("cf-connecting-ip") ?? "local";

export async function entrar(slug: string, dados: FormData) {
  const ok = await entrarParticipante(slug, lerLogin(t(dados, "login")), t(dados, "senha"));
  ir(slug, ok ? "" : "?erro=entrar");
}

export async function criar(slug: string, dados: FormData) {
  const cpf = t(dados, "cpf").replace(/\D/g, ""), email = t(dados, "email").trim().toLowerCase(), senha = t(dados, "senha");
  if (!cpfValido(cpf) || email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) ir(slug, "?erro=dados");
  if (!senhaValida(senha)) ir(slug, "?erro=senha");
  const [{ pode }] = await db()`select app.permitir_envio(${`part-criar:${slug}:${await ip()}`}, 20) as pode`;
  if (!pode) ir(slug, "?erro=muitos");
  const [{ id }] = await db()`select app.part_criar(${slug}, ${cpf}, ${email}, ${await gerarHash(senha)}) as id`;
  if (!id) ir(slug, "?erro=existe");
  await abrirSessao(slug, id);
  ir(slug);
}

export async function sair(slug: string) {
  await sairParticipante(slug);
  ir(slug);
}

export async function salvar(slug: string, dados: FormData) {
  const c = await eu(slug);
  if (!c?.acesso) ir(slug);
  ir(slug, `?r=${(await atualizarContato(slug, c!.acesso!, dados)) ? "salvo" : "erro"}`);
}

export async function desistir(slug: string, dados: FormData) {
  const c = await eu(slug);
  if (c?.acesso && dados.get("confirmo") === "on") await db()`select app.acomp_desistir(${slug}, ${c.acesso})`;
  ir(slug);
}

export async function foto(slug: string, dados: FormData) {
  const c = await eu(slug);
  if (!c) ir(slug);
  let conteudo: Buffer | null = null;
  if (t(dados, "acao") !== "remover") {
    const envio = dados.get("foto");
    conteudo = envio instanceof File && envio.size && envio.size <= 300 * 1024 ? limparJpeg(Buffer.from(await envio.arrayBuffer())) : null;
    if (!conteudo) ir(slug, "?erro=foto");
  }
  await db()`select app.part_foto_gravar(${slug}, ${c!.sessao}, ${conteudo})`;
  ir(slug);
}

export async function trocarSenha(slug: string, dados: FormData) {
  const c = await eu(slug);
  if (!c) ir(slug);
  const nova = t(dados, "nova"), chave = `part:${slug}:${c!.cpf}`;
  const [{ bloqueado }] = await db()`select * from app.login_buscar(${chave})`;
  if (bloqueado) ir(slug, "?erro=muitos");
  if (!(await conferirSenha(t(dados, "atual"), c!.senha_hash))) {
    await db()`select app.login_falhou(${chave})`;
    ir(slug, "?erro=atual");
  }
  if (!senhaValida(nova)) ir(slug, "?erro=senha");
  await db()`select app.part_senha(${slug}, ${c!.sessao}, ${await gerarHash(nova)})`;
  ir(slug, "?r=senha");
}

export async function pedirRedefinicao(slug: string, dados: FormData) {
  const login = lerLogin(t(dados, "login")), origem = await ip();
  // responde logo e envia depois: o tempo de resposta não revela se a conta existe
  if (emailLigado() && login) after(async () => {
    const [{ pode }] = await db()`select app.permitir_envio(${"redefinir-ip:" + origem}, 10) as pode`;
    if (!pode) return;
    const { codigo, hash } = novoCodigo();
    const [{ email }] = await db()`select app.part_redefinir_pedir(${slug}, ${login}, ${hash}) as email`;
    const [camp] = await db()`select * from app.publico(${slug})`;
    if (email) await enviarEmail({ para: email, assunto: `${camp.nome}: redefinir a senha`,
      texto: `Para criar uma senha nova, abra o endereço abaixo (vale por 1 hora e só funciona uma vez):\n\n${urlPublica()}/${slug}/minha-conta/redefinir/${codigo}\n\nSe você não pediu, ignore esta mensagem.` })
      .catch((e) => console.error("Falha ao enviar e-mail:", e.message));
  });
  redirect(`/${slug}/minha-conta/esqueci?enviado=1`);
}

export async function redefinir(slug: string, token: string, dados: FormData) {
  const senha = t(dados, "senha");
  if (!senhaValida(senha)) redirect(`/${slug}/minha-conta/redefinir/${token}?erro=senha`);
  const [{ ok }] = await db()`select app.part_redefinir_usar(${slug}, ${resumo(token)}, ${await gerarHash(senha)}) as ok`;
  if (!ok) redirect(`/${slug}/minha-conta/redefinir/${token}?erro=link`);
  ir(slug, "?r=redefinida");
}

export async function ligarAvisos(slug: string, s: { endpoint: string; keys?: Record<string, string> }) {
  const c = await eu(slug);
  const endpoint = String(s?.endpoint ?? ""), p256dh = String(s?.keys?.p256dh ?? ""), auth = String(s?.keys?.auth ?? "");
  if (!c || !endpointValido(endpoint) || !chavesValidas(p256dh, auth)) return false;
  const [{ ok }] = await db()`select app.part_aviso_gravar(${slug}, ${c.sessao}, ${endpoint}, ${p256dh}, ${auth}) as ok`;
  return ok as boolean;
}

export async function desligarAvisos(slug: string, endpoint: string) {
  const c = await eu(slug);
  if (c) await db()`select app.part_aviso_remover(${slug}, ${c.sessao}, ${String(endpoint).slice(0, 1000)})`;
}
