import { contaDaSessao, exigirAcesso } from "@/lib/auth";
import { adminDoServidor } from "@/lib/atualizacao";
import { situacaoHa } from "@/lib/alta-disponibilidade";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await exigirAcesso(slug, "configuracao.gerenciar");
  if (!adminDoServidor((await contaDaSessao()).email)) return new Response(null, { status: 404 });
  return Response.json(await situacaoHa(), { headers: { "cache-control": "no-store" } });
}
