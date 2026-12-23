import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { itensDoMenu } from "@/lib/menu.mjs";

export default async function Painel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { acampamento, permissoes } = await exigirAcesso(slug);
  const itens = itensDoMenu(permissoes);
  return (<>
    <h1>{acampamento.nome}</h1>
    <ul className="blocos">{itens.map(([rota, texto]) => <li key={rota}><Link href={`/${slug}/${rota}`}>{texto}</Link></li>)}</ul>
    {!itens.length && <p>Seu login ainda não tem nenhum módulo liberado. Fale com o administrador.</p>}
  </>);
}
