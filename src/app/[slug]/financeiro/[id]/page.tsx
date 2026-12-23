import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { Tabela, TD, Titulo } from "../../../ui";
import { resumo } from "@/lib/pagamentos.mjs";

export default async function Financeiro({ params, searchParams }: {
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
      servos: await tx`select t.nome as setor, s.funcao, g.forma, g.pago, g.valor from app.servo s join app.setor t on t.id = s.setor_id
        left join app.servo_pagamento g on g.servo_id = s.id where s.edicao_id = ${id} and s.status = 'ATIVO' order by t.ordem, t.nome`,
      campistas: await tx`select pago, pagamento_forma as forma from app.participacao where edicao_id = ${id}`,
    };
  });
  if (!d) notFound();
  const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const regra = (l: readonly any[]) => resumo(l as never, d.e as never) as { esperado: number; arrecadado: number; pagaram: number; porForma: Record<string, number>; semForma: number };
  const setores = [...new Set(d.servos.map((s) => s.setor as string))];
  const geral = regra(d.servos);
  const valor = Number(d.e.valor_campista);
  const pagos = d.campistas.filter((c) => c.pago && !["ISENTO", "PAGO OUTRA MISSAO"].includes(c.forma));
  const isentos = d.campistas.filter((c) => c.forma === "ISENTO").length;
  const recCampistas = pagos.length * valor;
  const soma = (formas: string[]) => pagos.filter((c) => formas.includes(c.forma)).length * valor;
  const pct = (a: number, b: number) => `${b ? Math.round((a / b) * 100) : 0}%`;
  const caixa = (v: string, r: string) => <div className="kpi-card"><div className="text-2xl font-bold font-mono text-[var(--ink)]">{v}</div><div className="text-xs text-[var(--ink-soft)]/70">{r}</div></div>;
  return (
    <div data-tela>
      <Titulo texto="Financeiro" sub={`${d.e.numero}º ${d.e.rotulo}`} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {caixa(brl(geral.arrecadado), `Arrecadado servos (esperado ${brl(geral.esperado)})`)}
        {caixa(verCampistas ? brl(recCampistas) : "—", "Arrecadado campistas")}
        {caixa(brl(geral.arrecadado + recCampistas), "Total geral")}
        {caixa(verCampistas ? `${pagos.length}/${d.campistas.length}` : "—", "Neocampistas pagos")}
      </div>
      {geral.semForma > 0 && <p className="mb-4 text-sm text-[var(--signal)]">{geral.semForma} servo(s) pago(s) sem forma de pagamento.</p>}
      <Tabela colunas={["Setor", "Dinheiro", "PIX/Débito", "Esperado", "Isento", "Qtd. servos", "Pagaram", "%"]}>
        {setores.map((s) => {
          const lista = d.servos.filter((x) => x.setor === s), r = regra(lista);
          return <tr key={s}><td className={TD}>{s}</td><td className={TD}>{brl(r.porForma.DINHEIRO ?? 0)}</td><td className={TD}>{brl((r.porForma.PIX ?? 0) + (r.porForma["DÉBITO"] ?? 0))}</td>
            <td className={TD}>{brl(r.esperado)}</td><td className={TD}>{lista.filter((x) => x.forma === "ISENTO").length}</td><td className={TD}>{lista.length}</td><td className={TD}>{r.pagaram}</td><td className={TD}>{pct(r.pagaram, lista.length)}</td></tr>;
        })}
        {verCampistas && (
          <tr className="bg-[var(--paper)] font-medium"><td className={TD}>NEO-CAMPISTAS</td><td className={TD}>{brl(soma(["DINHEIRO"]))}</td><td className={TD}>{brl(soma(["PIX", "DÉBITO"]))}</td>
            <td className={TD}>{brl((d.campistas.length - isentos) * valor)}</td><td className={TD}>{isentos}</td><td className={TD}>{d.campistas.length}</td><td className={TD}>{pagos.length}</td><td className={TD}>{pct(pagos.length, d.campistas.length)}</td></tr>
        )}
      </Tabela>
    </div>
  );
}
