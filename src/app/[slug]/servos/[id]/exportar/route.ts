import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { baixar, planilha } from "@/lib/planilha.mjs";
import { compararServos } from "@/lib/ordem.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, servos: await tx`select p.nome, p.celular, p.cidade, p.camiseta, s.funcao, s.status, s.confirmado, s.ordem, s.cerco_hora, t.nome as setor
      from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${id} and s.status = 'ATIVO' and not p.ocultar_export order by t.ordem, t.nome` };
  });
  if (!d) return new Response(null, { status: 404 });
  if (!d.servos.length) return new Response("Nenhum servo ativo no quadrante.", { status: 400 });
  const setores = [...new Set(d.servos.map((s) => s.setor as string))];
  const folhas = setores.map((setor) => {
    const lista = d.servos.filter((s) => s.setor === setor).sort(compararServos);
    return { nome: setor, titulo: `${setor} — ${d.e.nome} — total: ${lista.length}`,
      colunas: [["NOME", 38], ["CELULAR", 18], ["CIDADE", 20], ["FUNÇÃO", 16], ["CAMISETA", 11], ["CERCO", 16]] as [string, number][],
      linhas: lista.map((s) => [s.nome, s.celular ?? "", s.cidade ?? "", s.funcao, s.camiseta ?? "", s.cerco_hora == null ? "" : `${String(s.cerco_hora).padStart(2, "0")}:00`]) };
  });
  return baixar(await planilha(folhas), `quadrante-${d.e.nome}.xlsx`);
}
