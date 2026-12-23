import { Aviso, Tabela, TD, Titulo } from "../../../ui";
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
  return (
    <div data-tela className="max-w-2xl">
      <Link href={`/${slug}/pessoas`} className="btn-link text-sm">← Pessoas</Link>
      <Titulo texto={d.p.nome} />
      <Aviso erro={!!erro || !!existe}>{erro ? "Não foi possível salvar. Confira os campos." : existe ? "Já existe alguém com esse nome. Confira se é a mesma pessoa antes de cadastrar outra." : ok ? "Salvo." : null}</Aviso>
      {d.p.bloqueada_em && <Aviso erro>Bloqueada para servir. {d.p.bloqueio_motivo}</Aviso>}
      {d.g.ate && <Aviso erro>Na geladeira até {d.g.ate}.{!admin && " Consulte o diretor espiritual."}</Aviso>}
      {existe && editar && (
        <details className="card p-4 mb-4"><summary className="cursor-pointer text-sm font-medium">É outra pessoa (homônimo)</summary>
          <form className="mt-3 space-y-3" action={salvar.bind(null, slug, null)}><input type="hidden" name="homonimo" value="1" /><Campos p={{ nome: d.p.nome }} /><button className="btn-primary px-4 py-2 text-sm">Cadastrar assim mesmo</button></form></details>)}
      <form className="card p-4 mb-4" action={salvar.bind(null, slug, id)}>
        <fieldset className="space-y-3" disabled={!editar}><Campos p={d.p as never} />{editar && <button className="btn-primary px-4 py-2 text-sm">Salvar</button>}</fieldset>
      </form>
      <Tabela titulo="Já serviu" colunas={["Missão", "Setor", "Função", "Situação"]}>
        {d.serviu.map((s, i) => <tr key={i}><td className={TD}>{s.numero}º {s.rotulo}</td><td className={TD}>{s.setor}</td><td className={TD}>{s.funcao.toLowerCase()}</td><td className={TD}>{s.status.toLowerCase()}</td></tr>)}
        {!d.serviu.length && <tr><td colSpan={4} className={`${TD} text-[var(--ink-soft)]/60`}>Nunca.</td></tr>}
      </Tabela>
      {admin && (
        <div className="card p-4 mb-4 space-y-3">
          <h2 className="font-semibold text-[var(--ink)]">🧊 Geladeira</h2>
          <ul className="text-sm space-y-1">{d.registros.map((r, i) => <li key={i}>até {r.ate} · {r.motivo} · pedido por {r.solicitado_por}{r.retirada_em ? " · retirada" : ""}</li>)}</ul>
          {d.g.ate
            ? <form action={geladeira.bind(null, slug, id)}><input type="hidden" name="acao" value="tirar" /><button className="qd-btn-ghost text-sm">Tirar da geladeira</button></form>
            : <form className="space-y-3" action={geladeira.bind(null, slug, id)}>
                <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Até quando<input type="date" name="ate" min={d.g.hoje} required className="input text-sm w-full" /></label>
                <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Motivo<textarea name="motivo" required minLength={3} maxLength={1000} rows={2} className="input text-sm w-full" /></label>
                <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Quem solicitou<input name="solicitado" required minLength={3} maxLength={150} className="input text-sm w-full" /></label>
                <button className="qd-btn-ghost text-sm">Colocar na geladeira</button></form>}
        </div>)}
      {admin && (d.p.bloqueada_em
        ? <form action={bloquear.bind(null, slug, id)}><input type="hidden" name="acao" value="desbloquear" /><button className="qd-btn-ghost text-sm">Desbloquear</button></form>
        : <form className="card p-4 space-y-3" action={bloquear.bind(null, slug, id)}><h2 className="font-semibold text-[var(--ink)]">Bloquear para servir</h2><input type="hidden" name="acao" value="bloquear" />
            <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Motivo<input name="motivo" required maxLength={500} className="input text-sm w-full" /></label><button className="btn-danger-link">Bloquear</button></form>)}
    </div>
  );
}
