import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) return new Response(null, { status: 404 });
  const [f] = await noContexto(contaId, acampamento.id, (tx) => tx`select dados from app.foto_pre_ficha where pre_ficha_id = ${id}`);
  if (!f) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(f.dados as Buffer), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-cache", "x-content-type-options": "nosniff" } });
}
