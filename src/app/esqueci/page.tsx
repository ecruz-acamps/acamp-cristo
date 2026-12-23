import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { emailLigado, enviarEmail, urlPublica } from "@/lib/email.mjs";
import { novoToken, resumo } from "@/lib/redefinicao.mjs";
import { Cartao } from "../cartao";

export const dynamic = "force-dynamic";

async function pedir(dados: FormData) {
  "use server";
  const email = String(dados.get("email")).trim().toLowerCase().slice(0, 200);
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? "local";
  // responde logo e envia depois: o tempo de resposta não revela se a conta existe
  if (emailLigado() && email) after(async () => {
    const [{ pode }] = await db()`select app.permitir_envio(${"redefinir-ip:" + ip}, 10) as pode`;
    if (!pode) return;
    const token = novoToken();
    const [{ ok }] = await db()`select app.redefinicao_pedir(${email}, ${resumo(token)}) as ok`;
    if (ok) await enviarEmail({ para: email, assunto: "Acamp Cristo: redefinir a senha",
      texto: `Para criar uma senha nova, abra o endereço abaixo (vale por 1 hora e só funciona uma vez):\n\n${urlPublica()}/redefinir/${token}\n\nSe você não pediu, ignore esta mensagem.` })
      .catch((e) => console.error("Falha ao enviar e-mail:", e.message));
  });
  redirect("/esqueci?enviado=1");
}

export default async function Esqueci({ searchParams }: { searchParams: Promise<{ enviado?: string }> }) {
  const { enviado } = await searchParams;
  return (
    <Cartao titulo="Esqueci minha senha">
      {!emailLigado() ? <p className="text-sm">O envio de e-mail não está configurado neste servidor. Peça ao administrador do acampamento para redefinir a sua senha.</p>
        : enviado ? <p className="text-sm">Se houver uma conta com esse e-mail, o link chega em alguns minutos. Confira também a caixa de spam.</p>
        : (<form action={pedir} className="space-y-3">
          <input name="email" type="email" required placeholder="E-mail" autoComplete="username" className="input" />
          <button className="btn-primary w-full py-2.5">Enviar link</button></form>)}
      <p className="text-center"><Link href="/login" className="btn-link text-sm">Voltar para o login</Link></p>
    </Cartao>
  );
}
