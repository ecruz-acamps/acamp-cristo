import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { resumo } from "@/lib/pagamentos.mjs";
import { camisetas, cidades } from "@/lib/relatorios.mjs";
import { Imprimir } from "../../fichas-online/imprimir";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const linha = (l: (string | null)[]) => camisetas(l).map(([t, n]) => `${t}: ${n}`).join(" · ") || "—";

export default async function Relatorio({ params }: { params: Promise<{ slug: string; edicao: string }> }) {
  const { slug, edicao } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.valor_interna, e.valor_externa, e.valor_campista, m.rotulo from app.edicao e
      join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    if (!e) return null;
    return { e,
      servos: await tx`select p.nome, p.camiseta, p.cidade, t.nome as setor, s.funcao, g.forma, g.pago, g.valor
        from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
          left join app.servo_pagamento g on g.servo_id = s.id
        where s.edicao_id = ${edicao} and s.status = 'ATIVO' order by t.ordem, t.nome, p.nome`,
      campistas: await tx`select f.cidade, c.camiseta, c.pago, c.pagamento_forma as forma, t.nome as tribo
        from app.participacao c join app.pre_ficha f on f.id = c.pre_ficha_id left join app.tribo t on t.id = c.tribo_id
        where c.edicao_id = ${edicao} order by t.nome nulls last`,
    };
  });
  if (!d) notFound();
  const tribos = [...new Set(d.campistas.map((c) => c.tribo ?? "sem tribo"))];
  const setores = [...new Set(d.servos.map((s) => s.setor))];
  const pag = d.servos as unknown as Parameters<typeof resumo>[0];
  const geral = resumo(pag, d.e as unknown as Parameters<typeof resumo>[1]);
  const pagantes = d.campistas.filter((c) => c.pago && c.forma !== "ISENTO" && c.forma !== "PAGO OUTRA MISSAO");
  const recCampistas = pagantes.length * Number(d.e.valor_campista);
  return (<>
    <p className="naoimprime"><Link href={`/${slug}/relatorios`}>← Relatórios</Link></p>
    <h1>Relatório · {d.e.numero}º {d.e.rotulo}</h1>
    <p className="naoimprime"><Imprimir /></p>
    <h2>Camisetas</h2>
    <p><strong>Total geral:</strong> {linha([...d.servos, ...d.campistas].map((x) => x.camiseta))}</p>
    <p><strong>Servos ({d.servos.length}):</strong> {linha(d.servos.map((x) => x.camiseta))}</p>
    <p><strong>Campistas ({d.campistas.length}):</strong> {linha(d.campistas.map((x) => x.camiseta))}</p>
    <ul>{tribos.map((t) => <li key={t}>{t}: {linha(d.campistas.filter((c) => (c.tribo ?? "sem tribo") === t).map((c) => c.camiseta))}</li>)}</ul>
    <h2>Financeiro</h2>
    <p>Total arrecadado: <strong>{brl(geral.arrecadado + recCampistas)}</strong> (servos {brl(geral.arrecadado)}, campistas {brl(recCampistas)}).</p>
    <p>Campistas: {pagantes.length} pagaram, {d.campistas.filter((c) => !c.pago).length} sem pagamento.</p>
    {Object.keys(geral.porForma).length > 0 && <p>Servos por forma: {Object.entries(geral.porForma).map(([f, v]) => `${f}: ${brl(v)}`).join(" · ")}</p>}
    <table><thead><tr><th>Setor</th><th>Pagaram</th><th>Devem</th><th>Arrecadado</th><th>Esperado</th></tr></thead><tbody>
      {setores.map((s) => { const r = resumo(pag.filter((x) => x.setor === s), d.e as unknown as Parameters<typeof resumo>[1]);
        return <tr key={s}><td>{s}</td><td>{r.pagaram}</td><td>{r.devem}</td><td>{brl(r.arrecadado)}</td><td>{brl(r.esperado)}</td></tr>; })}
    </tbody></table>
    <h2>Cidades</h2>
    <table><thead><tr><th>Cidade</th><th>Campistas</th><th>Servos</th></tr></thead><tbody>
      {cidades(d.campistas.map((c) => c.cidade), d.servos.map((s) => s.cidade)).map((c) => <tr key={c.nome}><td>{c.nome}</td><td>{c.campistas}</td><td>{c.servos}</td></tr>)}
    </tbody></table>
  </>);
}
