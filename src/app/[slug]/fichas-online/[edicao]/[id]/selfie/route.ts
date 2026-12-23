import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; edicao: string; id: string }> }) {
  const { slug, edicao, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (![edicao, id].every((x) => /^[0-9a-f-]{36}$/.test(x))) return new Response(null, { status: 404 });
  const [s] = await noContexto(contaId, acampamento.id, (tx) => tx`select s.dados from app.ficha_selfie s
    join app.ficha_online f on f.id = s.ficha_id where f.id = ${id} and f.edicao_id = ${edicao}`);
  if (!s) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(s.dados as Buffer), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
