import Link from "next/link";
import { Fragment } from "react";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregarFila, filtrarFila } from "@/lib/fila-lista.mjs";
import { resumirPorCidade } from "@/lib/resumo.mjs";
import { STATUS } from "@/lib/prefichas.mjs";
import { TD, Tabela, Titulo } from "../../../ui";

export default async function Resumo({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ status?: string }>;
}) {
  const { slug } = await params;
  const status = (await searchParams).status || "fila";
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    linhas: await carregarFila(tx), modalidades: await tx`select valor, rotulo from app.modalidade order by ordem, rotulo`,
  }));
  const { total, cidades } = resumirPorCidade(filtrarFila(d.linhas, { status }));
  const numeros = (g: Record<string, any>) => (<>{d.modalidades.map((m) => <td key={m.valor} className={`${TD} text-right`}>{g[m.valor] ?? 0}</td>)}
    <td className={`${TD} text-right font-semibold`}>{g.total}</td></>);
  return (
    <div data-tela>
      <Titulo texto="Resumo por cidade e bairro" sub={`${total.total} pré-ficha(s)`}>
        <a href={`/${slug}/prefichas/resumo/exportar?status=${status}`} className="qd-btn qd-btn-ghost text-sm">Exportar CSV</a>
        <Link href={`/${slug}/prefichas`} className="qd-btn qd-btn-ghost text-sm">← Fila</Link>
      </Titulo>
      <form className="mb-4 flex gap-2 text-sm"><select name="status" aria-label="Status" defaultValue={status} className="input !w-64">
        <option value="fila">Na fila (aguardando + em contato)</option><option value="todos">Todos os status</option>
        {Object.entries(STATUS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select><button className="btn-primary px-4 py-2">Filtrar</button></form>
      <Tabela colunas={["Cidade / bairro", ...d.modalidades.map((m) => m.rotulo as string), "Total"]}>
        {cidades.map((c) => (<Fragment key={c.nome}>
          <tr className="bg-[#f3f5fb]"><th className={`${TD} text-left`}>{c.nome}</th>{numeros(c)}</tr>
          {c.bairros.map((b) => <tr key={b.nome}><td className={`${TD} !pl-8`}>{b.nome}</td>{numeros(b)}</tr>)}
        </Fragment>))}
        <tr><th className={`${TD} text-left`}>Total geral</th>{numeros(total)}</tr>
      </Tabela>
    </div>
  );
}
