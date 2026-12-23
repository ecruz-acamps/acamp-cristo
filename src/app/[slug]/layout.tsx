import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { acessoSeLogado, sair } from "@/lib/auth";
import { adminDoServidor, situacao } from "@/lib/atualizacao";
import { Moldura } from "./menu";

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
  return <Moldura slug={slug} camp={camp} sairAction={sairAction}>{children}</Moldura>;
}
