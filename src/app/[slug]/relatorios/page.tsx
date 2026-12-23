import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { coordenacao } from "@/lib/relatorios.mjs";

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
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Relatórios</h1>
    <h2>Por edição</h2>
    <p>{d.totais.pessoas} pessoas cadastradas · {d.totais.veteranos} serviram duas vezes ou mais.</p>
    <table><thead><tr><th>Edição</th><th>Servos</th><th>Campistas</th></tr></thead><tbody>
      {d.edicoes.map((e) => <tr key={e.id}><td><Link href={`/${slug}/relatorios/${e.id}`}>{e.nome}</Link>{!e.encerrada_em && " (aberta)"}</td><td>{e.servos}</td><td>{e.campistas}</td></tr>)}
    </tbody></table>
    <h2>Já foram coordenadores, auxiliares ou apoio</h2>
    <p><small>Somente edições encerradas.</small></p>
    <form><input name="q" defaultValue={q} placeholder="Buscar por nome" /> <button>Buscar</button></form>
    {lista.map((l) => (<details key={l.id}><summary>{l.nome} ({l.vezes.length})</summary><ul>{l.vezes.map((v, i) => <li key={i}>{v}</li>)}</ul></details>))}
    {!lista.length && <p>Nenhum registro.</p>}
  </>);
}
