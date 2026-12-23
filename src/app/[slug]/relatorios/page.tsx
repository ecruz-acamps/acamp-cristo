import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { coordenacao } from "@/lib/relatorios.mjs";
import { Tabela, TD, Titulo } from "../../ui";

export default async function Relatorios({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }>;
}) {
  const { slug } = await params;
  const q = String((await searchParams).q ?? "").slice(0, 100);
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    edicoes: await tx`select e.id, e.numero || 'º ' || m.rotulo as nome, e.encerrada_em,
        (select count(*)::int from app.servo s where s.edicao_id = e.id and s.status = 'ATIVO') as servos,
        (select count(*)::int from app.participacao p where p.edicao_id = e.id) as campistas
      from app.edicao e join app.modalidade m on m.valor = e.modalidade order by e.data_inicio desc nulls last, e.numero desc`,
    totais: (await tx`select count(*)::int as pessoas, count(*) filter (where n >= 2)::int as veteranos from
      (select p.id, (select count(*) from app.servo s where s.pessoa_id = p.id and s.status = 'ATIVO') as n from app.pessoa p) x`)[0],
    // só conta quem serviu de fato: ativo em edição encerrada
    coord: await tx`select s.pessoa_id, p.nome, s.funcao, t.nome as setor, e.numero || 'º ' || m.rotulo as edicao
      from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
        join app.edicao e on e.id = s.edicao_id join app.modalidade m on m.valor = e.modalidade
      where s.status = 'ATIVO' and s.funcao <> 'INTEGRANTE' and e.encerrada_em is not null
        and (${q} = '' or position(app.chave_local(${q}) in app.chave_local(p.nome)) > 0)
      order by e.data_inicio nulls first, e.numero`,
  }));
  const lista = coordenacao(d.coord);
  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto="Relatórios" sub={`${d.totais.pessoas} pessoas cadastradas · ${d.totais.veteranos} serviram duas vezes ou mais.`} />
      <Tabela titulo="Por edição" colunas={["Edição", "Servos", "Campistas"]}>
        {d.edicoes.map((e) => <tr key={e.id}><td className={TD}><Link href={`/${slug}/relatorios/${e.id}`} className="font-medium hover:underline">{e.nome}</Link>{!e.encerrada_em && <span className="ml-2 text-xs text-[var(--ink-soft)]/60">aberta</span>}</td>
          <td className={`${TD} font-mono`}>{e.servos}</td><td className={`${TD} font-mono`}>{e.campistas}</td></tr>)}
      </Tabela>
      <h2 className="font-bold mb-1">Já foram coordenadores, auxiliares ou apoio</h2>
      <p className="text-xs text-[var(--ink-soft)]/70 mb-3">Somente edições encerradas.</p>
      <form className="flex flex-wrap gap-2 mb-4"><input name="q" defaultValue={q} placeholder="Buscar por nome" aria-label="Buscar por nome" className="input w-full sm:w-72" /><button className="btn-primary px-4 py-2 text-sm">Buscar</button></form>
      <div className="space-y-2">
        {lista.map((l) => (<details key={l.id} className="card p-3"><summary className="cursor-pointer text-sm font-medium">{l.nome} ({l.vezes.length})</summary>
          <ul className="mt-2 space-y-1 text-sm text-[var(--ink-soft)]">{l.vezes.map((v: string, i: number) => <li key={i}>{v}</li>)}</ul></details>))}
      </div>
      {!lista.length && <p className="text-sm text-[var(--ink-soft)]/60">Nenhum registro.</p>}
    </div>
  );
}
