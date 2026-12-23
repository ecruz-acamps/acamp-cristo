import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { CAMPOS, STATUS } from "@/lib/prefichas.mjs";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { acao } from "./acoes";
import { LinkAcesso } from "./link-acesso";

export default async function Ficha({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, id } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) notFound();
  const { f, historico } = await noContexto(contaId, acampamento.id, async (tx) => ({
    f: (await tx`select f.*, f.data_nascimento::text as nascimento,
      (select posicao from app.posicoes() x where x.id = f.id) as posicao from app.pre_ficha f where id = ${id}`)[0],
    historico: await tx`select id, em, tipo, texto, autor from app.pre_ficha_historico where pre_ficha_id = ${id} order by em desc`,
  }));
  if (!f) notFound();
  const tudo: Record<string, string> = { ...f.dados, ...f, data_nascimento: f.nascimento };
  const texto = (v: string) => (v === "sim" ? "Sim" : v === "nao" ? "Não" : v);
  return (<>
    <p><Link href={`/${slug}/prefichas`}>← Fila</Link></p>
    <h1>{f.nome_completo}</h1>
    <p>{STATUS[f.status]}{f.posicao ? ` · posição ${f.posicao}` : ""}</p>
    {podeAgirNaFila(permissoes) && (
      <form className="col" action={acao.bind(null, slug, id)}>
        <select name="acao"><option value="observacao">Anotar observação</option><option value="status">Mudar status</option>
          <option value="recusa">Registrar recusa do chamado</option><option value="fim_da_fila">Mover para o fim da fila</option></select>
        <select name="status" defaultValue={f.status}>{Object.entries(STATUS).filter(([v]) => v !== "retirado" || f.status === v).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
        <input name="texto" placeholder="Comentário ou motivo" maxLength={1000} />
        <button>Aplicar</button>
        {erro && <span className="erro">Não aplicado. Recusa e fim da fila exigem comentário e a pessoa na fila.</span>}
      </form>
    )}
    {podeAgirNaFila(permissoes) && <LinkAcesso slug={slug} id={id} />}
    <h2>Dados</h2>
    <table><tbody>{CAMPOS.filter(([c]) => tudo[c]).map(([c, r]) => <tr key={c}><th>{r}</th><td>{texto(tudo[c])}</td></tr>)}
      {[["cpf", "CPF"], ["conjuge_nome", "Cônjuge"], ["conjuge_telefone", "Telefone do cônjuge"]].filter(([c]) => tudo[c]).map(([c, r]) => <tr key={c}><th>{r}</th><td>{tudo[c]}</td></tr>)}</tbody></table>
    <h2>Histórico</h2>
    <table><tbody>{historico.map((h) => <tr key={h.id}><td>{h.em.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td><td>{h.tipo.replaceAll("_", " ")}</td><td>{h.texto}{h.autor ? ` (${h.autor})` : ""}</td></tr>)}</tbody></table>
  </>);
}
