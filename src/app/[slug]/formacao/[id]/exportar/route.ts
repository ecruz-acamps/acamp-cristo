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
    return { e, servos: await tx`select p.nome, p.celular, t.nome as setor, t.ordem as ordem_setor, s.funcao, s.status, s.confirmado, s.ordem,
        s.formacao1, s.formacao2, s.formacao3, s.motivo_falta1, s.motivo_falta2, s.motivo_falta3,
        (select count(*)::int from app.servo x where x.pessoa_id = p.id) as vezes
      from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${id} and s.status = 'ATIVO' and (s.formacao1 = false or s.formacao2 = false or s.formacao3 = false)` };
  });
  if (!d) return new Response(null, { status: 404 });
  const situacao = (v: boolean | null) => (v === false ? "Faltou" : v ? "Presente" : "");
  const lista = [...d.servos].sort((a, b) => a.ordem_setor - b.ordem_setor || a.setor.localeCompare(b.setor, "pt-BR") || compararServos(a, b));
  return baixar(await planilha([{ nome: "Faltas na formação", titulo: `Faltas na formação — ${d.e.nome} — ${lista.length} servos (${lista.filter((s) => s.vezes <= 1).length} no 1º servir)`,
    colunas: [["NOME", 38], ["CELULAR", 18], ["SETOR", 24], ["FUNÇÃO", 16], ["1º SERVIR?", 12], ["1ª FORMAÇÃO", 14], ["2ª FORMAÇÃO", 14], ["3ª FORMAÇÃO", 14], ["MOTIVO 1ª", 30], ["MOTIVO 2ª", 30], ["MOTIVO 3ª", 30]],
    linhas: lista.map((s) => [s.nome, s.celular ?? "", s.setor, s.funcao, s.vezes <= 1 ? "Sim" : "Não", situacao(s.formacao1), situacao(s.formacao2), situacao(s.formacao3),
      s.motivo_falta1 ?? "", s.motivo_falta2 ?? "", s.motivo_falta3 ?? ""]) }]), `faltas-formacao-${d.e.nome}.xlsx`);
}
