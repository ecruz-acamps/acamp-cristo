import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { baixar, planilha } from "@/lib/planilha.mjs";
import { ligarConjuges } from "@/lib/conjuges.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; edicao: string }> }) {
  const { slug, edicao } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) return new Response(null, { status: 404 });
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    if (!e) return null;
    return { e, candidatos: await tx`select id, nome, cpf, dados, status from app.candidato where edicao_id = ${edicao} order by nome` };
  });
  if (!d) return new Response(null, { status: 404 });
  const titulos = [...new Set(d.candidatos.flatMap((c) => (c.dados.respostas ?? []).map((r: { titulo: string }) => r.titulo as string)))] as string[];
  const pares = ligarConjuges(d.candidatos.map((c) => ({ id: c.id as string, nome: c.nome as string, ...(c.dados as object) })));
  const nomes = new Map(d.candidatos.map((c) => [c.id as string, c.nome as string]));
  const simNao = (v: unknown) => (v == null ? "" : v ? "Sim" : "Não");
  return baixar(await planilha([{ nome: "Candidatos", titulo: `Candidatos — ${d.e.nome} — ${d.candidatos.length}`,
    colunas: ["NOME", "CPF", "CELULAR", "STATUS", "DISPONÍVEL", "CASADO(A)", "CÔNJUGE", "CELULAR DO CÔNJUGE", "CÔNJUGE CAMPISTA", "CÔNJUGE INSCRITO", ...titulos].map((t) => [t, 24] as [string, number]),
    linhas: d.candidatos.map((c) => [c.nome, c.cpf, c.dados.celular ?? "", c.status, simNao(c.dados.disponivel), simNao(c.dados.casado), c.dados.conjugeNome ?? "", c.dados.conjugeCelular ?? "", simNao(c.dados.conjugeCampista), nomes.get(pares.get(c.id) ?? "") ?? "",
      ...titulos.map((t) => [(c.dados.respostas ?? []).find((r: { titulo: string }) => r.titulo === t)?.valor ?? ""].flat().join(", "))]) }]), `candidatos-${d.e.nome}.xlsx`);
}
