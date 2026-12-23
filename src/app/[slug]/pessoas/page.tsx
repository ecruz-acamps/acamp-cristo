import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { salvar } from "./acoes";
import { Campos } from "./formulario";

export default async function Pessoas({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; erro?: string }>;
}) {
  const { slug } = await params;
  const { q = "", erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  const busca = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const pessoas = await noContexto(contaId, acampamento.id, (tx) => tx`select id, nome, celular, cidade, bloqueada_em from app.pessoa
    where nome ilike ${busca} or celular ilike ${busca} order by nome limit 200`);
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Pessoas</h1>
    {erro && <p className="erro">Não foi possível salvar. Confira os campos.</p>}
    <form><input name="q" defaultValue={q} placeholder="Nome ou celular" /> <button>Buscar</button></form>
    <table><tbody>{pessoas.map((p) => <tr key={p.id}><td><Link href={`/${slug}/pessoas/${p.id}`}>{p.nome}</Link>{p.bloqueada_em ? <span className="erro"> · bloqueada</span> : null}</td><td>{p.celular}</td><td>{p.cidade}</td></tr>)}</tbody></table>
    {!pessoas.length && <p>Ninguém encontrado.</p>}
    {pessoas.length === 200 && <p><small>Mostrando as primeiras 200. Use a busca.</small></p>}
    {pode(permissoes, "quadrante.editar") && (<>
      <h2>Cadastrar pessoa</h2>
      <form className="col" action={salvar.bind(null, slug, null)}><Campos /><button>Cadastrar</button></form>
    </>)}
  </>);
}
