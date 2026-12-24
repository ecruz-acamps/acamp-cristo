import { db } from "@/lib/db";

/** App instalável: um por acampamento; "?p=1" abre na conta do participante. */
export async function GET(pedido: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [camp] = await db()`select * from app.publico(${slug})`;
  if (!camp) return new Response("Não encontrado.", { status: 404 });
  const [m] = await db()`select * from app.marca(${slug})`;
  const inicio = new URL(pedido.url).searchParams.has("p") ? `/${slug}/minha-conta` : `/${slug}`;
  return Response.json({
    name: camp.nome, short_name: String(camp.nome).slice(0, 12), lang: "pt-BR", id: inicio, start_url: inicio, scope: `/${slug}`,
    display: "standalone", background_color: "#ffffff", theme_color: m?.cor_principal ?? "#24405e",
    icons: [192, 512].map((n) => ({ src: `/icone-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "any maskable" })),
  }, { headers: { "content-type": "application/manifest+json" } });
}
