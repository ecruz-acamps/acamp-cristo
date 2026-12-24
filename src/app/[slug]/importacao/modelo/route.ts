import { exigirAcesso } from "@/lib/auth";
import { modeloCsv } from "@/lib/importacao.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  await exigirAcesso((await params).slug, "*");
  return new Response(modeloCsv(), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="modelo-pre-fichas.csv"' } });
}
