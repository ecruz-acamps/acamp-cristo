import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregarFila, celula, filtrarFila } from "@/lib/fila-lista.mjs";
import { resumirPorCidade } from "@/lib/resumo.mjs";

export async function GET(pedido: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    linhas: await carregarFila(tx), modalidades: await tx`select valor, rotulo from app.modalidade order by ordem, rotulo`,
  }));
  const { cidades } = resumirPorCidade(filtrarFila(d.linhas, { status: new URL(pedido.url).searchParams.get("status") || "fila" }));
  const linhas = [["Cidade", "Bairro", ...d.modalidades.map((m) => m.rotulo), "Total"],
    ...cidades.flatMap((c) => c.bairros.map((b) => [c.nome, b.nome, ...d.modalidades.map((m) => b[m.valor] ?? 0), b.total]))];
  return new Response("\ufeff" + linhas.map((l) => l.map(celula).join(";")).join("\r\n"), { headers: {
    "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="resumo-por-cidade.csv"', "cache-control": "no-store",
  } });
}
