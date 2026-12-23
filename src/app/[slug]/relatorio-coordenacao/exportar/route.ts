import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { baixar, planilha } from "@/lib/planilha.mjs";
import { montar, rotulo, type Linha } from "@/lib/coordenacao.mjs";
import { participacoes } from "@/lib/coordenacao-dados";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const partes = await noContexto(contaId, acampamento.id, async (tx) => [...await participacoes(tx)]);
  const r = montar(partes, Object.fromEntries(new URL(req.url).searchParams));
  const folha = (nome: string, linhas: Linha[]) => ({ nome, titulo: nome,
    colunas: [["NOME", 36], ["VEZES (TOTAL)", 14], ["MISSÃO", 28], ["SETOR", 26], ["FUNÇÃO", 14]] as [string, number][],
    linhas: linhas.flatMap((l) => l.vezes.map((v) => [l.nome, l.total, v.missao, v.setor, rotulo(v.funcao)])) });
  return baixar(await planilha([folha("Coordenação da missão", r.missao), folha("Coordenação de setores", r.setores)]), "relatorio-coordenacao.xlsx");
}
