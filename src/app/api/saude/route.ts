import { db } from "@/lib/db";

// Sem login: o vigia da alta disponibilidade usa para saber se o sistema e o banco respondem. Não expõe dados.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db()`select 1`;
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
