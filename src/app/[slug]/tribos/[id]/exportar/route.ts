import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { baixar, planilha } from "@/lib/planilha.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, fichas: await tx`select t.nome as tribo, t.cor, p.numero, f.nome_completo as nome, f.telefone from app.participacao p
      join app.pre_ficha f on f.id = p.pre_ficha_id join app.tribo t on t.id = p.tribo_id where p.edicao_id = ${id} order by t.nome, f.nome_completo` };
  });
  if (!d) return new Response(null, { status: 404 });
  if (!d.fichas.length) return new Response("Nenhuma tribo tem campistas ainda.", { status: 400 });
  const folhas = [...new Set(d.fichas.map((f) => f.tribo as string))].map((tribo) => {
    const lista = d.fichas.filter((f) => f.tribo === tribo);
    return { nome: tribo, titulo: `TRIBO ${tribo.toUpperCase()} — ${d.e.nome} — ${lista.length} campistas`, cor: /^#[0-9a-f]{6}$/i.test(lista[0].cor) ? lista[0].cor : undefined,
      colunas: [["Nº", 8], ["NOME", 46], ["TELEFONE", 20]] as [string, number][], linhas: lista.map((f) => [f.numero ?? "", f.nome, f.telefone ?? ""]) };
  });
  return baixar(await planilha(folhas), `tribos-${d.e.nome}.xlsx`);
}
