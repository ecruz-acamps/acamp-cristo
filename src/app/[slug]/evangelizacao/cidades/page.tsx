import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acaoCidade } from "../acoes";

export default async function Cidades({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string }> }) {
  const { slug } = await params;
  const { c } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  const cidades = await noContexto(contaId, acampamento.id, (tx) => tx`select id, nome, apelidos, vizinhas from app.cidade order by nome`);
  const editar = pode(permissoes, "quadrante.editar");
  const atual = cidades.find((x) => x.id === c);
  const nome = new Map(cidades.map((x) => [x.id, x.nome]));
  const enviar = acaoCidade.bind(null, slug);
  return (<>
    <p><Link href={`/${slug}/servos`}>← Edições</Link></p>
    <h1>Cidades vizinhas</h1>
    <p><small>Uma equipe não visita casas da cidade de quem está nela; cidades vizinhas têm preferência.</small></p>
    {editar && (<>
      <form action={enviar}><input type="hidden" name="acao" value="carregar" /><button>Carregar cidades de Santa Catarina</button> <small>vizinhança pronta só para a Grande Florianópolis</small></form>
      <form action={enviar}><input type="hidden" name="acao" value="nova" /><input name="nome" required maxLength={80} placeholder="Outra cidade" /> <button>Adicionar</button></form></>)}
    {atual && editar && (<form className="col" action={enviar}><input type="hidden" name="acao" value="salvar" /><input type="hidden" name="id" value={atual.id} />
      <h2>{atual.nome}</h2>
      <label>Outras formas de escrever (uma por linha)<textarea name="apelidos" rows={4} defaultValue={atual.apelidos.join("\n")} /></label>
      <label>Cidades vizinhas (Ctrl ou toque para marcar várias)<select name="vizinhas" multiple size={12} defaultValue={atual.vizinhas}>
        {cidades.filter((x) => x.id !== atual.id).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      <button>Salvar</button></form>)}
    <ul>{cidades.map((x) => (<li key={x.id}>{editar ? <Link href={`/${slug}/evangelizacao/cidades?c=${x.id}`}>{x.nome}</Link> : x.nome}
      {x.vizinhas.length > 0 && <small> · vizinhas: {x.vizinhas.map((v: string) => nome.get(v)).join(", ")}</small>}</li>))}</ul>
  </>);
}
