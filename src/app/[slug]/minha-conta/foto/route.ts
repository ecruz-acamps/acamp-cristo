import { db } from "@/lib/db";
import { sessaoParticipante } from "@/lib/participante";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await sessaoParticipante();
  const [x] = s ? await db()`select app.part_foto(${slug}, ${s}) as dados` : [];
  if (!x?.dados) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(x.dados as Buffer), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
