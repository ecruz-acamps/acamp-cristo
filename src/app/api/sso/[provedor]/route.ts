import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { enderecoRetorno, iniciar, provedores } from "@/lib/sso.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ provedor: string }> }) {
  const { provedor } = await params;
  const p = provedores().find((x) => x.id === provedor);
  const retorno = p && enderecoRetorno(p.id);
  if (!p || !retorno) redirect("/login?erro=externo");
  const { url, guardar } = iniciar(p, retorno);
  // lax: o cookie precisa voltar quando o provedor redireciona para cá
  (await cookies()).set("sso", JSON.stringify({ provedor: p.id, ...guardar }), {
    httpOnly: true, sameSite: "lax", path: "/api/sso", maxAge: 600, secure: process.env.COOKIE_INSEGURO !== "1",
  });
  redirect(url);
}
