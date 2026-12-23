import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { FORMAS, valorServo, resumo } from "@/lib/pagamentos.mjs";
import { salvar, salvarValores } from "../acoes";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default async function Formacao({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, id } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.valor_interna, e.valor_externa, m.rotulo
      from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, servos: await tx`select s.id, s.funcao, s.formacao1, s.formacao2, s.formacao3, s.motivo_falta1, s.motivo_falta2,
        s.motivo_falta3, p.nome, t.nome as setor, g.forma, g.valor, g.pago
      from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      left join app.servo_pagamento g on g.servo_id = s.id
      where s.edicao_id = ${id} and s.status = 'ATIVO' order by t.ordem, p.nome` };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const r = resumo(d.servos as never, d.e as never);
  const setores = [...new Set(d.servos.map((s) => s.setor as string))];
  return (<>
    <p><Link href={`/${slug}/servos/${id}`}>← Quadrante</Link></p>
    <h1>Formações e pagamentos · {d.e.numero}º {d.e.rotulo}</h1>
    {erro && <p className="erro">Não foi possível salvar. Confira os valores e se a edição está aberta.</p>}
    <p>Esperado {reais(r.esperado)} · arrecadado {reais(r.arrecadado)} · pendente {reais(r.esperado - r.arrecadado)} · {r.pagaram} quitados, {r.devem} devendo</p>
    <p><small>{Object.entries(r.porForma).map(([f, v]) => `${f}: ${reais(v)}`).join(" · ")}{r.semForma ? ` · ${r.semForma} pago(s) sem forma informada` : ""}</small></p>
    <p><small>Presença: {[1, 2, 3].map((n) => `${n}ª: ${d.servos.filter((s) => s[`formacao${n}`] === true).length} presentes, ${d.servos.filter((s) => s[`formacao${n}`] === false).length} faltas`).join(" · ")}</small></p>
    {editar && (
      <form action={salvarValores.bind(null, slug, id)}>
        <label>Equipe interna (R$) <input name="interna" inputMode="decimal" defaultValue={d.e.valor_interna} required size={8} /></label>{" "}
        <label>Equipe externa (R$) <input name="externa" inputMode="decimal" defaultValue={d.e.valor_externa} required size={8} /></label>{" "}
        <button>Salvar valores</button></form>
    )}
    {setores.map((setor) => (
      <section key={setor}>
        <h2>{setor}</h2>
        {d.servos.filter((s) => s.setor === setor).map((s) => (
          <details key={s.id}>
            <summary>{s.nome} · formações {[1, 2, 3].map((n) => s[`formacao${n}`] === true ? "✓" : s[`formacao${n}`] === false ? "✗" : "–").join(" ")} · {reais(valorServo(s as never, d.e as never))}{s.pago || s.forma === "PAGO OUTRA MISSAO" ? " pago" : ""}</summary>
            <form className="col" action={salvar.bind(null, slug, id, s.id)}>
              <fieldset className="col" disabled={!editar}>
                {[1, 2, 3].map((n) => (
                  <p key={n}>{n}ª formação{" "}
                    <select name={`f${n}`} defaultValue={s[`formacao${n}`] === true ? "sim" : s[`formacao${n}`] === false ? "nao" : ""}>
                      <option value="">—</option><option value="sim">Presente</option><option value="nao">Faltou</option></select>{" "}
                    <input name={`m${n}`} placeholder="Motivo da falta" defaultValue={s[`motivo_falta${n}`] ?? ""} /></p>
                ))}
                <label>Forma de pagamento<select name="forma" defaultValue={s.forma ?? ""}><option value="">—</option>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></label>
                <label>Valor combinado (vazio = regra)<input name="valor" inputMode="decimal" defaultValue={s.valor ?? ""} /></label>
                <label><input type="checkbox" name="pago" defaultChecked={!!s.pago} /> Pago</label>
                {editar && <button>Salvar</button>}
              </fieldset>
            </form>
          </details>
        ))}
      </section>
    ))}
    {!d.servos.length && <p>Nenhum servo ativo nesta edição.</p>}
  </>);
}
