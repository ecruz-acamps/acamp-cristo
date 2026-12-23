import { after } from "next/server";
import { db } from "@/lib/db";
import { integracao } from "@/lib/whatsapp";
import { processarEvento, type Evento } from "@/lib/comprovantes";
import { assinaturaValida } from "@/lib/whatsapp-regras.mjs";

// Webhook da Orkesio de um acampamento: só aceita entrega assinada com o segredo daquele acampamento.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const [camp] = await db()`select * from app.publico(${(await params).slug})`;
  const c = camp && await integracao(camp.id);
  if (!c?.wa_segredo) return new Response("Desligado.", { status: 404 });
  if (Number(req.headers.get("content-length") ?? 0) > 262144) return new Response("Grande demais.", { status: 413 });
  const corpo = await req.text();
  if (corpo.length > 262144) return new Response("Grande demais.", { status: 413 });
  const h = { id: req.headers.get("webhook-id"), timestamp: req.headers.get("webhook-timestamp"), assinatura: req.headers.get("webhook-signature") };
  if (!assinaturaValida(c.wa_segredo, h, corpo)) return new Response("Assinatura inválida.", { status: 401 });
  let ev: Evento;
  try { ev = JSON.parse(corpo); } catch { return new Response("JSON inválido.", { status: 400 }); }
  after(() => processarEvento(camp.id, c, ev));
  return Response.json({ ok: true });
}
