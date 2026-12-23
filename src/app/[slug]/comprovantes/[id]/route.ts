import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) return new Response(null, { status: 404 });
  const [c] = await noContexto(contaId, acampamento.id, async (tx) => {
    const r = await tx`select tipo, dados from app.comprovante where id = ${id}`;
    if (r.length) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${acampamento.id}, ${contaId}, 'comprovante.ver', ${tx.json({ comprovante: id })})`;
    return r;
  });
  if (!c) return new Response(null, { status: 404 });
  const ext = ({ "application/pdf": "pdf", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[c.tipo as string] ?? "jpg";
  return new Response(new Uint8Array(c.dados as Buffer), { headers: { "content-type": c.tipo as string,
    "content-disposition": `inline; filename="comprovante-${id}.${ext}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
