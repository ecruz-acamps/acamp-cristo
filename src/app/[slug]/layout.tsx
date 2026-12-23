import { acessoSeLogado } from "@/lib/auth";
import { itensDoMenu } from "@/lib/menu.mjs";
import { Moldura } from "./menu";

export default async function Camp({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await acessoSeLogado(slug);
  return <Moldura slug={slug} camp={a && { nome: a.nome, itens: itensDoMenu(a.permissoes) }}>{children}</Moldura>;
}
