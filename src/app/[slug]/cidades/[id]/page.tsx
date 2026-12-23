import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { Tabela, TD, Titulo } from "../../../ui";

export default async function PorCidade({ params, searchParams }: {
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
    return { e, servos: await tx`select s.id, p.nome, p.cidade, t.nome as setor from app.servo s join app.pessoa p on p.id = s.pessoa_id
      join app.setor t on t.id = s.setor_id where s.edicao_id = ${id} and s.status = 'ATIVO' order by p.nome` };
  });
  if (!d) notFound();
  const grupos = new Map<string, any[]>();
  for (const s of d.servos) { const c = s.cidade?.trim() || "SEM CIDADE"; grupos.set(c, [...(grupos.get(c) ?? []), s]); }
  const ordenado = [...grupos].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  return (
    <div data-tela>
      <Titulo texto="Servos por Cidade" sub={`${d.e.numero}º ${d.e.rotulo}`} />
      <div className="grid md:grid-cols-2 gap-4 items-start">
        {ordenado.map(([cidade, lista]) => (
          <details key={cidade} className="card p-4">
            <summary className="cursor-pointer font-medium text-[var(--ink)]">{cidade} <span className="ml-1 rounded-full bg-[var(--sky)]/10 px-2 text-xs">{lista.length}</span></summary>
            <ul className="mt-3 space-y-1 text-sm">{lista.map((s) => <li key={s.id} className="flex justify-between gap-2"><span>{s.nome}</span><span className="text-xs text-[var(--ink-soft)]/60">{s.setor}</span></li>)}</ul>
          </details>
        ))}
      </div>
      {!ordenado.length && <p className="text-[var(--ink-soft)]/60">Nenhum servo encontrado.</p>}
    </div>
  );
}
