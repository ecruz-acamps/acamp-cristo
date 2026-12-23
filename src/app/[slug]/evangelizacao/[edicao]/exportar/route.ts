import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregar } from "@/lib/evang-dados";
import { baixar, planilha } from "@/lib/planilha.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; edicao: string }> }) {
  const { slug, edicao } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) return new Response(null, { status: 404 });
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e, ...(await carregar(tx, edicao)) } : null;
  });
  if (!d) return new Response(null, { status: 404 });
  if (!d.equipes.length) return new Response("Nenhuma equipe ainda.", { status: 400 });
  return baixar(await planilha([
    { nome: "Equipes", titulo: `EQUIPES DE EVANGELIZAÇÃO — ${d.e.nome}`, colunas: [["EQUIPE", 16], ["NOME", 38], ["CELULAR", 18], ["CIDADE", 22], ["CARRO", 8]],
      linhas: d.equipes.flatMap((q) => q.membros.map((m) => [q.nome, m.nome, m.celular ?? "", m.cidade ?? "", m.tem_carro ? "SIM" : ""])) },
    { nome: "Casas", titulo: `CASAS — ${d.e.nome}`, colunas: [["EQUIPE", 16], ["Nº", 7], ["NOME", 38], ["ENDEREÇO", 40], ["BAIRRO", 22], ["CIDADE", 22], ["TELEFONE", 18]],
      linhas: d.equipes.flatMap((q) => q.casas.map((c) => [q.nome, c.numero ?? "", c.nome, c.endereco ?? "", c.bairro ?? "", c.cidade ?? "", c.telefone ?? ""])) },
  ]), `evangelizacao-${d.e.nome}.xlsx`);
}
