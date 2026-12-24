import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { entrarExterno } from "@/lib/auth";
import { concluir, enderecoRetorno, provedores } from "@/lib/sso.mjs";

export async function GET(req: Request, { params }: { params: Promise<{ provedor: string }> }) {
  const { provedor } = await params;
  const p = provedores().find((x) => x.id === provedor);
  const jar = await cookies();
  let guardado: { provedor?: string; estado?: string; nonce?: string; verificador?: string } = {};
  try { guardado = JSON.parse(jar.get("sso")?.value ?? "{}"); } catch {}
  jar.delete({ name: "sso", path: "/api/sso" }); // cada tentativa vale uma vez
  const q = new URL(req.url).searchParams;
  const codigo = q.get("code"), retorno = p && enderecoRetorno(p.id);
  let ok = false;
  if (p && retorno && codigo && guardado.provedor === p.id && guardado.estado && q.get("state") === guardado.estado) {
    try {
      const quem = await concluir(p, { codigo, retorno, verificador: guardado.verificador!, nonce: guardado.nonce! });
      ok = await entrarExterno(p.id, quem.sujeito, quem.email);
      if (!ok) console.warn(`Login externo sem conta correspondente: ${p.id} ${quem.email}`);
    } catch (e) {
      console.warn(String(e));
    }
  }
  redirect(ok ? "/" : "/login?erro=externo");
}
