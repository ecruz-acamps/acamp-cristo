import { db } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const [r] = await db()`select app.marca_logo(${(await params).slug}) as logo`;
  if (!r.logo) return new Response("Sem logo.", { status: 404 });
  return new Response(new Uint8Array(r.logo), { headers: { "content-type": "image/png", "x-content-type-options": "nosniff", "cache-control": "public, max-age=86400" } });
}
