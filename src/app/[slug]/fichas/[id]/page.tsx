import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao, salvar } from "../acoes";
import { Formulario } from "../formulario";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default async function Fichas({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ q?: string; ok?: string; erro?: string }>;
}) {
  const { slug, id } = await params;
  const { q = "", ok, erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.valor_campista, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e,
      nucleos: await tx`select id, nome from app.nucleo order by nome`,
      fichas: await tx`select f.id::text, f.nome_completo as nome, f.telefone, f.dados->>'cpf' as cpf, p.numero, n.nome as nucleo, t.nome as tribo,
          p.camiseta, p.pagamento_forma as forma, p.pago from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id
        left join app.nucleo n on n.id = p.nucleo_id left join app.tribo t on t.id = p.tribo_id
        where p.edicao_id = ${id} order by p.numero nulls first, f.nome_completo`,
      desistencias: await tx`select numero, nome, nucleo, motivo from app.desistencia where edicao_id = ${id} order by em desc`,
    };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "prefichas.editar") && !d.e.encerrada_em;
  const lista = q ? d.fichas.filter((f) => norm(`${f.numero ?? ""} ${f.nome} ${f.telefone} ${f.cpf ?? ""} ${f.nucleo ?? ""} ${f.tribo ?? ""}`).includes(norm(q))) : d.fichas;
  const pagantes = d.fichas.filter((f) => f.pago && !["ISENTO", "PAGO OUTRA MISSAO"].includes(f.forma));
  const quitados = d.fichas.filter((f) => f.pago || ["ISENTO", "PAGO OUTRA MISSAO"].includes(f.forma));
  const porTamanho: Record<string, number> = {};
  for (const f of d.fichas) porTamanho[f.camiseta ?? "sem tamanho"] = (porTamanho[f.camiseta ?? "sem tamanho"] ?? 0) + 1;
  const camisetas = Object.entries(porTamanho).map(([c, n]) => `${c}: ${n}`).join(" · ");
  const base = `/${slug}/fichas/${id}`;
  return (<>
    <p><Link href={`/${slug}/edicoes/${id}`}>← Edição</Link></p>
    <h1>Fichas · {d.e.numero}º {d.e.rotulo}</h1>
    {ok && <p><strong>Salvo.</strong></p>}
    {erro && <p className="erro">Não foi possível aplicar. A desistência exige o motivo.</p>}
    <p>{d.fichas.length} neocampistas · {quitados.length} quitados, {d.fichas.length - quitados.length} pendentes · arrecadado {reais(pagantes.length * Number(d.e.valor_campista))}</p>
    <p><small>Camisetas: {camisetas || "nenhuma"}</small></p>
    {editar && (<form action={acao.bind(null, slug, id)}><input type="hidden" name="acao" value="valor" />
      <label style={{ display: "inline" }}>Valor por campista (R$) <input name="valor" inputMode="decimal" size={8} defaultValue={d.e.valor_campista} required /></label> <button>Salvar valor</button></form>)}
    <form><input name="q" defaultValue={q} placeholder="Nome, nº, celular, CPF, núcleo ou tribo" size={34} /> <button>Buscar</button></form>
    <table><thead><tr><th>Nº</th><th>Nome</th><th>Núcleo</th><th>Situação</th></tr></thead><tbody>{lista.map((f) => (
      <tr key={f.id}><td>{f.numero ?? "—"}</td><td><Link href={`${base}/${f.id}`}>{f.nome}</Link>{f.tribo ? <small> · {f.tribo}</small> : null}</td>
        <td>{f.nucleo}</td><td>{f.pago || ["ISENTO", "PAGO OUTRA MISSAO"].includes(f.forma) ? "quitado" : <span className="erro">pendente</span>}</td></tr>))}</tbody></table>
    {!lista.length && <p>Nenhuma ficha.</p>}
    {editar && (<><h2>Cadastrar ficha de papel</h2>
      <Formulario nova salvar={salvar.bind(null, slug, id, null)} valores={{ uf: "SC" }} nucleos={d.nucleos as never} base={base} /></>)}
    {d.desistencias.length > 0 && (<><h2>Desistências ({d.desistencias.length})</h2>
      <ul>{d.desistencias.map((x, i) => <li key={i}>{x.numero ? `nº ${x.numero} · ` : ""}{x.nome}{x.nucleo ? ` · ${x.nucleo}` : ""}: {x.motivo}</li>)}</ul></>)}
  </>);
}
