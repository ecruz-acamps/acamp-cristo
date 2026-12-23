import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { baixar, planilha } from "@/lib/planilha.mjs";
import { HORAS, faixa } from "@/lib/cerco.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, servos: await tx`select p.nome, s.cerco_hora, t.nome as setor from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${id} and s.status = 'ATIVO' and s.cerco_hora is not null and not p.ocultar_export order by t.ordem, t.nome, p.nome` };
  });
  if (!d) return new Response(null, { status: 404 });
  if (!d.servos.length) return new Response("Ninguém escalado no Cerco.", { status: 400 });
  const folhas = [...new Set(d.servos.map((s) => s.setor as string))].map((setor) => ({ nome: setor, titulo: `${setor} — Cerco de Jericó — ${d.e.nome}`,
    colunas: [["HORÁRIO", 16], ["QTD.", 8], ["SERVOS", 80]] as [string, number][],
    linhas: HORAS.map((h) => { const n = d.servos.filter((s) => s.setor === setor && s.cerco_hora === h).map((s) => s.nome); return [faixa(h), n.length, n.join(", ")]; }) }));
  return baixar(await planilha(folhas), `grade-24h-cerco-${d.e.nome}.xlsx`);
}
