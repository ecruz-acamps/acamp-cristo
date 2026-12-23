import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { Tabela, TD, Titulo } from "../../../ui";

export default async function PorSetor({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.valor_interna, e.valor_externa, e.valor_campista, m.rotulo from app.edicao e
      join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, grupos: await tx`select t.id, t.nome, count(*)::int as n from app.servo s join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${id} and s.status = 'ATIVO' group by t.id, t.nome, t.ordem order by t.ordem, t.nome` };
  });
  if (!d) notFound();
  return (
    <div data-tela className="max-w-2xl">
      <Titulo texto="Servos por Setor" sub={`${d.e.numero}º ${d.e.rotulo}`} />
      <Tabela colunas={["Setor", "Qtd. servos", ""]}>
        {d.grupos.map((g) => <tr key={g.id}><td className={TD}>{g.nome}</td><td className={TD}>{g.n}</td>
          <td className={`${TD} text-right`}><Link href={`/${slug}/servos/${id}?setor=${g.id}`} className="btn-link">Ver lista</Link></td></tr>)}
        <tr className="bg-[var(--paper)] font-bold"><td className={TD}>Total</td><td className={TD}>{d.grupos.reduce((a, g) => a + g.n, 0)}</td><td /></tr>
      </Tabela>
    </div>
  );
}
