import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { db } from "@/lib/db";
import { emailLigado, enviarEmail, urlPublica } from "@/lib/email.mjs";
import { novoToken, resumo } from "@/lib/redefinicao.mjs";
import { gerarHash } from "@/lib/senha.mjs";
import { Cartao } from "../../cartao";

export const dynamic = "force-dynamic";

async function pedir(slug: string, dados: FormData) {
  "use server";
  const t = (k: string) => String(dados.get(k) ?? "");
  const nome = t("nome").trim().slice(0, 120), email = t("email").trim().toLowerCase().slice(0, 200), senha = t("senha");
  if (nome.length < 3 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || senha.length < 10 || senha.length > 200) redirect(`/${slug}/cadastro-equipe?erro=1`);
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  const [{ pode }] = await db()`select app.permitir_envio(${"equipe-ip:" + ip}, 10) as pode`;
  if (!pode) redirect(`/${slug}/cadastro-equipe?erro=muitos`);
  const hash = await gerarHash(senha); // calculado sempre: o tempo não revela se o e-mail já existe
  if (emailLigado()) after(async () => {
    const token = novoToken();
    const [{ ok }] = await db()`select app.pedido_criar(${slug}, ${nome}, ${email}, ${hash}, ${resumo(token)}) as ok`;
    if (ok) await enviarEmail({ para: email, assunto: "Confirme o seu e-mail",
      texto: `Olá, ${nome.split(" ")[0]}!\n\nPara confirmar o seu cadastro na equipe, abra o endereço abaixo (vale por 24 horas):\n\n${urlPublica()}/${slug}/cadastro-equipe?t=${token}\n\nDepois um administrador libera o seu acesso. Se não foi você, ignore esta mensagem.` })
      .catch((e) => console.error("Falha ao enviar e-mail:", e.message));
  });
  redirect(`/${slug}/cadastro-equipe?enviado=1`);
}

// confirmar por botão: leitores de e-mail que abrem links sozinhos não confirmam ninguém
async function confirmar(slug: string, token: string) {
  "use server";
  const [p] = await db()`select * from app.pedido_confirmar(${resumo(token)})`;
  if (p && emailLigado()) after(async () => {
    for (const para of p.administradores as string[]) await enviarEmail({ para, assunto: `${p.acampamento}: cadastro aguardando liberação`,
      texto: `${p.nome} (${p.email}) confirmou o e-mail e pede acesso à equipe.\n\nPara liberar: ${urlPublica()}/${p.slug}/usuarios` })
      .catch((e) => console.error("Falha ao enviar e-mail:", e.message));
  });
  redirect(`/${slug}/cadastro-equipe?${p ? "confirmado=1" : "erro=link"}`);
}

export default async function CadastroEquipe({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string; erro?: string; enviado?: string; confirmado?: string }>;
}) {
  const { slug } = await params;
  const q = await searchParams;
  const [{ nome }] = await db()`select app.cadastro_equipe_aberto(${slug}) as nome`;
  if (!nome) notFound();
  return (
    <Cartao titulo="Cadastro da equipe">
      {q.erro && <p className="text-sm text-[var(--signal)]">{q.erro === "link" ? "Link inválido ou vencido. Faça o cadastro de novo." : q.erro === "muitos" ? "Muitas tentativas. Aguarde uma hora." : "Confira o nome, o e-mail e a senha (mínimo de 10 caracteres)."}</p>}
      {!emailLigado() ? <p className="text-sm">O envio de e-mail não está configurado neste servidor. Peça a um administrador para criar o seu acesso.</p>
        : q.confirmado ? <p className="text-sm">E-mail confirmado. Agora é só esperar um administrador liberar o seu acesso.</p>
        : q.enviado ? <p className="text-sm">Se o e-mail puder ser cadastrado, o link de confirmação chega em alguns minutos. Se você já tem acesso, use “Esqueci minha senha”.</p>
        : q.t ? <form action={confirmar.bind(null, slug, q.t)}><button className="btn-primary w-full py-2.5">Confirmar meu e-mail</button></form>
        : (<form action={pedir.bind(null, slug)} className="space-y-3">
          <input name="nome" required minLength={3} maxLength={120} placeholder="Nome completo" aria-label="Nome completo" autoComplete="name" className="input" />
          <input name="email" type="email" required placeholder="E-mail" aria-label="E-mail" autoComplete="username" className="input" />
          <input name="senha" type="password" required minLength={10} placeholder="Senha (mínimo 10 caracteres)" aria-label="Senha" autoComplete="new-password" className="input" />
          <button className="btn-primary w-full py-2.5">Pedir acesso</button></form>)}
      <p className="text-center"><Link href="/login" className="btn-link text-sm">Ir para o login</Link></p>
    </Cartao>
  );
}
