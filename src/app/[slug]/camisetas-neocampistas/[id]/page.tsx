import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { TD, Titulo } from "../../../ui";

const ORDEM = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4", null];

export default async function CamisetasNeocampistas({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, fichas: await tx`select f.id::text, p.numero, f.nome_completo as nome, p.camiseta, t.nome as tribo, t.cor from app.participacao p
      join app.pre_ficha f on f.id = p.pre_ficha_id left join app.tribo t on t.id = p.tribo_id where p.edicao_id = ${id} order by t.nome nulls last, f.nome_completo` };
  });
  if (!d) notFound();
  const tamanhos = (lista: readonly any[]) => (
    <div className="flex flex-wrap gap-1.5">{ORDEM.map((t) => {
      const n = lista.filter((c) => c.camiseta === t).length;
      return n ? <span key={t ?? "sem"} className={`rounded-full border px-2 py-0.5 text-xs ${t ? "bg-[#eef1f8] text-[var(--ink)]" : "border-[var(--signal)]/30 text-[var(--signal)]"}`}><strong>{t ?? "sem tamanho"}</strong>: {n}</span> : null;
    })}</div>);
  const grupos = [...new Set(d.fichas.map((f) => f.tribo as string | null))];
  return (
    <div data-tela>
      <Titulo texto="Camisetas dos Neocampistas" sub={`${d.e.numero}º ${d.e.rotulo} · por tribo, com o tamanho de cada um. O tamanho vem da ficha.`} />
      {!d.fichas.length ? <p className="text-sm">Nenhuma ficha cadastrada nesta missão.</p> : (<>
        <div className="card p-4 mb-6"><p className="mb-2 text-sm font-medium">Total ({d.fichas.length})</p>{tamanhos(d.fichas)}</div>
        <div className="grid gap-6 md:grid-cols-2">
          {grupos.map((g) => {
            const lista = d.fichas.filter((f) => f.tribo === g);
            return (<div key={g ?? "sem"} className="table-shell">
              <div className="qd-card-head flex items-center justify-between">
                <span className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-full" style={{ background: lista[0].cor ?? "#9aa3b2" }} />{g ? `TRIBO ${g.toUpperCase()}` : "SEM TRIBO"}</span>
                <span className="font-mono text-xs">{lista.length}</span></div>
              <div className="border-b border-[var(--line)] px-4 py-2">{tamanhos(lista)}</div>
              <table className="w-full text-sm"><thead className="qd-thead"><tr>{["Nº", "Nome", "Camiseta"].map((t) => <th key={t} className="px-4 py-1.5 text-left">{t}</th>)}</tr></thead>
                <tbody className="divide-y divide-[var(--line)]">{lista.map((c) => <tr key={c.id}><td className={`${TD} font-mono`}>{c.numero ?? "—"}</td><td className={TD}>{c.nome}</td><td className={`${TD} font-semibold`}>{c.camiseta ?? <span className="text-xs font-normal text-[var(--signal)]">sem tamanho</span>}</td></tr>)}</tbody></table>
            </div>);
          })}
        </div>
      </>)}
    </div>
  );
}
