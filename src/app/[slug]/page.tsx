import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { MODULOS, pode } from "@/lib/permissoes.mjs";

export default async function Painel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { acampamento, permissoes } = await exigirAcesso(slug);
  return (<>
    <p><Link href="/">← Acampamentos</Link></p>
    <h1>{acampamento.nome}</h1>
    <ul>
      {MODULOS.filter((m) => pode(permissoes, `${m.chave}.ver`) || (m.chave === "quadrante" && pode(permissoes, "quadrante.setor")) || (m.chave === "prefichas" && pode(permissoes, "prefichas.nucleo"))).map((m) => <li key={m.chave}>{m.chave === "prefichas" ? <Link href={`/${slug}/prefichas`}>{m.nome}</Link> : m.chave === "nucleos" && pode(permissoes, "nucleos.editar") ? <Link href={`/${slug}/nucleos`}>{m.nome}</Link> : m.chave === "quadrante" ? <Link href={`/${slug}/servos`}>{m.nome}</Link> : <>{m.nome} <small>(em construção)</small></>}</li>)}
      {pode(permissoes, "prefichas.ver") && <li><Link href={`/${slug}/edicoes`}>Edições e tribos</Link></li>}
      {(pode(permissoes, "prefichas.editar") || pode(permissoes, "prefichas.nucleo")) && <li><Link href={`/${slug}/fichas-online`}>Fichas online</Link></li>}
      {(pode(permissoes, "quadrante.ver") || pode(permissoes, "quadrante.editar")) && <li><Link href={`/${slug}/pessoas`}>Pessoas</Link></li>}
      {(pode(permissoes, "quadrante.ver") || pode(permissoes, "quadrante.editar")) && <li><Link href={`/${slug}/relatorios`}>Relatórios</Link></li>}
      {pode(permissoes, "configuracao.gerenciar") && <li><Link href={`/${slug}/configuracoes`}>Configurações</Link></li>}
      {pode(permissoes, "usuarios.gerenciar") && <li><Link href={`/${slug}/usuarios`}>Usuários e perfis</Link></li>}
    </ul>
  </>);
}
