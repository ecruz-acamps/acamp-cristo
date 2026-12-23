import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregar } from "@/lib/evang-dados";
import { Imprimir } from "../../../fichas-online/imprimir";

// ?casas=1: uma folha por equipe com as casas (só depois de fechar). Sem isso: a lista das equipes.
export default async function ImprimirEquipes({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string }>; searchParams: Promise<{ casas?: string }>;
}) {
  const { slug, edicao } = await params;
  const casas = (await searchParams).casas === "1";
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome, e.evang_fechada from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e, ...(await carregar(tx, edicao)) } : null;
  });
  if (!d) notFound();
  const voltar = <Link href={`/${slug}/evangelizacao/${edicao}`} className="btn-link text-sm">Voltar</Link>;
  if (casas && !d.e.evang_fechada) return <div data-tela><p className="text-sm mb-2">Feche a distribuição para imprimir as folhas.</p>{voltar}</div>;
  const porCidade = [...d.casas.reduce((m, c) => m.set(c.cidade || "sem cidade", (m.get(c.cidade || "sem cidade") ?? 0) + 1), new Map<string, number>())];
  return (
    <div data-tela>
      <div className="naoimprime mb-4 flex items-center gap-4"><Imprimir classe="qd-btn qd-btn-ghost text-sm" />
        {!casas && <a href={`/${slug}/evangelizacao/${edicao}/exportar`} className="btn-link text-sm">Exportar (.xlsx)</a>}{voltar}</div>
      {!casas && <><h1 className="page-title">Equipes de Evangelização</h1><p className="text-sm mb-6">{d.e.nome} · {d.equipes.length} equipe(s)</p></>}
      {d.equipes.length === 0 && <p className="text-sm">Nenhuma equipe ainda.</p>}
      <div className={casas ? "" : "grid gap-4 sm:grid-cols-2 print:grid-cols-2"}>
        {d.equipes.map((q) => (
          <section key={q.id} className={casas ? "mb-10" : "card p-3"} style={casas ? { breakAfter: "page" } : { breakInside: "avoid" }}>
            <h2 className="font-semibold text-lg">{q.nome} <span className="text-xs font-normal">{q.membros.length} integrante(s) · {q.carros} carro(s) · {q.casas.length} casa(s)</span></h2>
            {casas && <p className="text-sm mb-3">{d.e.nome}: Evangelização</p>}
            <ul className="mt-2 text-sm space-y-0.5">{q.membros.map((m) => (
              <li key={m.id}>{[m.nome + (m.tem_carro ? " (carro)" : ""), m.cidade, m.celular].filter(Boolean).join(" · ")}</li>))}</ul>
            {casas && (<><h3 className="font-medium mt-4 mb-1">Casas ({q.casas.length})</h3>
              <ol className="list-decimal pl-5 space-y-2 text-sm">{q.casas.map((c) => (
                <li key={c.id}><strong>#{c.numero} {c.nome}</strong><br />{[c.endereco, c.bairro, c.cidade, c.telefone].filter(Boolean).join(" · ")}</li>))}</ol></>)}
          </section>))}
      </div>
      {casas && <section><h2 className="font-semibold text-lg mb-2">Resumo: casas por cidade</h2><ul className="text-sm">{porCidade.map(([c, n]) => <li key={c}>{c}: {n}</li>)}</ul></section>}
    </div>
  );
}
