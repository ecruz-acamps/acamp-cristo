import { acessoSeLogado } from "@/lib/auth";
import { itensDoMenu } from "@/lib/menu.mjs";
import { Menu } from "./menu";

export default async function Camp({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await acessoSeLogado(slug);
  return (<>
    {a && <Menu slug={slug} nome={a.nome} itens={itensDoMenu(a.permissoes)} />}
    <main>{children}</main>
  </>);
}
