import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregarFila, celula, filtrarFila } from "@/lib/fila-lista.mjs";
import { STATUS } from "@/lib/prefichas.mjs";

export async function GET(pedido: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  const linhas = await noContexto(contaId, acampamento.id, carregarFila);
  const filtro = Object.fromEntries(new URL(pedido.url).searchParams);
  const topo = ["Posição", "Na fila desde", "Nome", "Modalidade", "Status", "Telefone", "E-mail", "Cidade", "UF", "Bairro"];
  const corpo = filtrarFila(linhas, filtro).map((l) =>
    [l.posicao, l.desde, l.nome, l.rotulo, (STATUS as Record<string, string>)[l.status], l.telefone, l.email, l.cidade, l.uf, l.bairro]);
  const csv = "\ufeff" + [topo, ...corpo].map((l) => l.map(celula).join(";")).join("\r\n");
  return new Response(csv, { headers: {
    "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="fila-espera.csv"', "cache-control": "no-store",
  } });
}
