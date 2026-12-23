import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { salvar, bloquear, geladeira } from "../acoes";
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
    const [g] = await tx`select to_char(app.geladeira_ate(${id}), 'DD/MM/YYYY') as ate, to_char(app.hoje(), 'YYYY-MM-DD') as hoje`;
    // só o administrador lê os registros (e o motivo); os demais recebem a lista vazia
    const registros = await tx`select to_char(ate, 'DD/MM/YYYY') as ate, motivo, solicitado_por, retirada_em from app.geladeira where pessoa_id = ${id} order by criada_em desc`;
    return { p, g, registros, serviu: await tx`select e.numero, m.rotulo, t.nome as setor, s.funcao, s.status from app.servo s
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
    {d.g.ate && <p className="erro">Na geladeira até {d.g.ate}.{!admin && " Consulte o diretor espiritual."}</p>}
    <form className="col" action={salvar.bind(null, slug, id)}>
      <fieldset className="col" disabled={!editar}><Campos p={d.p as never} />{editar && <button>Salvar</button>}</fieldset></form>
    <h2>Já serviu</h2>
    <ul>{d.serviu.map((s, i) => <li key={i}>{s.numero}º {s.rotulo} · {s.setor} · {s.funcao.toLowerCase()}{s.status !== "ATIVO" ? ` · ${s.status.toLowerCase()}` : ""}</li>)}</ul>
    {!d.serviu.length && <p>Nunca.</p>}
    {admin && (<><h2>Geladeira</h2>
      <ul>{d.registros.map((r, i) => <li key={i}>até {r.ate} · {r.motivo} · pedido por {r.solicitado_por}{r.retirada_em ? " · retirada" : ""}</li>)}</ul>
      {d.g.ate
        ? <form action={geladeira.bind(null, slug, id)}><input type="hidden" name="acao" value="tirar" /><button>Tirar da geladeira</button></form>
        : <form className="col" action={geladeira.bind(null, slug, id)}>
            <label>Até quando<input type="date" name="ate" min={d.g.hoje} required /></label>
            <label>Motivo<textarea name="motivo" required minLength={3} maxLength={1000} rows={2} /></label>
            <label>Quem solicitou<input name="solicitado" required minLength={3} maxLength={150} /></label>
            <button>Colocar na geladeira</button></form>}</>)}
    {admin && (d.p.bloqueada_em
      ? <form action={bloquear.bind(null, slug, id)}><input type="hidden" name="acao" value="desbloquear" /><button>Desbloquear</button></form>
      : <form className="col" action={bloquear.bind(null, slug, id)}><h2>Bloquear para servir</h2><input type="hidden" name="acao" value="bloquear" />
          <label>Motivo<input name="motivo" required maxLength={500} /></label><button>Bloquear</button></form>)}
  </>);
}
