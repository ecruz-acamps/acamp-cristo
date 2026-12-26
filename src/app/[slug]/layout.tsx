import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { acessoSeLogado, sair } from "@/lib/auth";
import { adminDoServidor, situacao } from "@/lib/atualizacao";
import { Moldura } from "./menu";
import { db } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { Canto } from "./piozinho/botao";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { manifest: `/${(await params).slug}/app.webmanifest` };
}

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await acessoSeLogado(slug);
  async function sairAction() {
    "use server";
    await sair();
    redirect("/login");
  }
  const camp = a && { ...a, escolhida: (await cookies()).get("edicao")?.value ?? null,
    novidades: adminDoServidor(a.usuario) ? (await situacao()).novidades.length : 0 };
  // valores conferidos pelo banco (#rrggbb): seguros dentro do <style>
  const [m] = await db()`select * from app.marca(${slug})`;
  const cores = m?.cor_principal && m.cor_destaque
    ? `:root{--ink:${m.cor_principal};--brass:${m.cor_destaque};--brass-bright:color-mix(in srgb, ${m.cor_destaque} 82%, white)}` : "";
  const logo = m?.logo_versao ? `/${slug}/marca/logo?v=${m.logo_versao}` : null;
  return <>{cores && <style>{cores}</style>}<Moldura slug={slug} camp={camp} logo={logo} sairAction={sairAction}>{children}</Moldura>
    {a && <Canto slug={slug} assistente={!!process.env.GEMINI_API_KEY && pode(a.permissoes, "assistente.usar")} />}</>;
}
