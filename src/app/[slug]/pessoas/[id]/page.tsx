import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { salvar, bloquear } from "../acoes";
import { Campos } from "../formulario";

export default async function Pessoa({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ ok?: string; erro?: string; existe?: string }>;
}) {
  const { slug, id } = await params;
  const { ok, erro, existe } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [p] = await tx`select * from app.pessoa where id = ${id}`;
    if (!p) return null;
    return { p, serviu: await tx`select e.numero, m.rotulo, t.nome as setor, s.funcao, s.status from app.servo s
      join app.edicao e on e.id = s.edicao_id join app.modalidade m on m.valor = e.modalidade
      join app.setor t on t.id = s.setor_id where s.pessoa_id = ${id} order by m.ordem, e.numero desc` };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar"), admin = pode(permissoes, "*");
  return (<>
    <p><Link href={`/${slug}/pessoas`}>← Pessoas</Link></p>
    <h1>{d.p.nome}</h1>
    {ok && <p><strong>Salvo.</strong></p>}
    {erro && <p className="erro">Não foi possível salvar. Confira os campos.</p>}
    {existe && <p className="erro">Já existe alguém com esse nome. Confira se é a mesma pessoa antes de cadastrar outra.</p>}
    {existe && editar && (<form className="col" action={salvar.bind(null, slug, null)}>
      <details><summary>É outra pessoa (homônimo)</summary><div className="col"><input type="hidden" name="homonimo" value="1" /><Campos p={{ nome: d.p.nome }} /><button>Cadastrar assim mesmo</button></div></details></form>)}
    {d.p.bloqueada_em && <p className="erro">Bloqueada para servir. {d.p.bloqueio_motivo}</p>}
    <form className="col" action={salvar.bind(null, slug, id)}>
      <fieldset className="col" disabled={!editar}><Campos p={d.p as never} />{editar && <button>Salvar</button>}</fieldset></form>
    <h2>Já serviu</h2>
    <ul>{d.serviu.map((s, i) => <li key={i}>{s.numero}º {s.rotulo} · {s.setor} · {s.funcao.toLowerCase()}{s.status !== "ATIVO" ? ` · ${s.status.toLowerCase()}` : ""}</li>)}</ul>
    {!d.serviu.length && <p>Nunca.</p>}
    {admin && (d.p.bloqueada_em
      ? <form action={bloquear.bind(null, slug, id)}><input type="hidden" name="acao" value="desbloquear" /><button>Desbloquear</button></form>
      : <form className="col" action={bloquear.bind(null, slug, id)}><h2>Bloquear para servir</h2><input type="hidden" name="acao" value="bloquear" />
          <label>Motivo<input name="motivo" required maxLength={500} /></label><button>Bloquear</button></form>)}
  </>);
}
