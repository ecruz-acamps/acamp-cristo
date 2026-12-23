import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) return new Response(null, { status: 404 });
  const [c] = await noContexto(contaId, acampamento.id, async (tx) => {
    const r = await tx`select tipo, conteudo from app.certidao where pre_ficha_id = ${id}`;
    if (r.length) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'certidao.ver', ${tx.json({ ficha: id })})`;
    return r;
  });
  if (!c) return new Response(null, { status: 404 });
  const ext = c.tipo === "application/pdf" ? "pdf" : c.tipo === "image/png" ? "png" : "jpg";
  return new Response(new Uint8Array(c.conteudo as Buffer), { headers: { "content-type": c.tipo,
    "content-disposition": `attachment; filename="certidao-${id}.${ext}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
