import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { Tabela, TD, Titulo } from "../../../ui";

export default async function Camisetas({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const verCampistas = pode(permissoes, "prefichas.ver");
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.valor_interna, e.valor_externa, e.valor_campista, m.rotulo from app.edicao e
      join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e,
      servos: await tx`select p.camiseta, count(*)::int as n from app.servo s join app.pessoa p on p.id = s.pessoa_id where s.edicao_id = ${id} and s.status = 'ATIVO' group by 1`,
      campistas: await tx`select camiseta, count(*)::int as n from app.participacao where edicao_id = ${id} group by 1`,
    };
  });
  if (!d) notFound();
  const total = (l: readonly any[]) => l.reduce((a, x) => a + x.n, 0);
  const qtd = (l: readonly any[], t: string | null) => l.find((x) => x.camiseta === t)?.n ?? 0;
  const tamanhos = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4", null];
  return (
    <div data-tela className="max-w-2xl">
      <Titulo texto="Camisetas" sub={`${d.e.numero}º ${d.e.rotulo}`} />
      <Tabela colunas={["Tamanho", "Servos", "Neocampistas (campistas)"]}>
        {tamanhos.map((t) => <tr key={t ?? "sem"}><td className={`${TD} font-medium`}>{t ?? "sem tamanho"}</td><td className={TD}>{qtd(d.servos, t)}</td><td className={TD}>{verCampistas ? qtd(d.campistas, t) : "—"}</td></tr>)}
        <tr className="bg-[var(--paper)] font-bold"><td className={TD}>Total</td><td className={TD}>{total(d.servos)}</td><td className={TD}>{verCampistas ? total(d.campistas) : "—"}</td></tr>
      </Tabela>
    </div>
  );
}
