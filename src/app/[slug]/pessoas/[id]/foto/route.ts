import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar", "quadrante.setor"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const [f] = await noContexto(contaId, acampamento.id, (tx) => tx`select app.foto_pessoa(${id}) as dados`);
  if (!f?.dados) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(f.dados), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" } });
}
