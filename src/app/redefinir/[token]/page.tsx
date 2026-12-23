import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { gerarHash } from "@/lib/senha.mjs";
import { resumo } from "@/lib/redefinicao.mjs";
import { Cartao } from "../../cartao";

export const metadata = { referrer: "no-referrer" };

export default async function Redefinir({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ erro?: string; ok?: string }>;
}) {
  const { token } = await params;
  const { erro, ok } = await searchParams;
  async function salvar(dados: FormData) {
    "use server";
    const nova = String(dados.get("nova")), repetida = String(dados.get("repetida"));
    if (nova.length < 10 || nova.length > 200 || nova !== repetida) redirect(`/redefinir/${encodeURIComponent(token)}?erro=1`);
    const [{ a }] = await db()`select app.redefinicao_valida(${resumo(token)}) as a`;
    if (!a) redirect(`/redefinir/${encodeURIComponent(token)}`);
    const [{ b }] = await db()`select app.redefinicao_usar(${resumo(token)}, ${await gerarHash(nova)}) as b`;
    redirect(`/redefinir/${encodeURIComponent(token)}${b ? "?ok=1" : ""}`);
  }
  const [{ valido }] = await db()`select app.redefinicao_valida(${resumo(token)}) as valido`;
  return (
    <Cartao titulo="Nova senha">
      {ok ? <p className="text-sm">Senha alterada. Entre com a senha nova.</p>
        : !valido ? <p className="text-sm">Este link não vale mais. <Link href="/esqueci" className="btn-link">Peça outro.</Link></p>
        : (<form action={salvar} className="space-y-3">
          <input name="nova" type="password" required minLength={10} placeholder="Senha nova (mínimo 10)" aria-label="Senha nova" autoComplete="new-password" className="input" />
          <input name="repetida" type="password" required minLength={10} placeholder="Repita a senha" aria-label="Repita a senha" autoComplete="new-password" className="input" />
          {erro && <p className="text-signal text-sm">As senhas precisam ser iguais e ter pelo menos 10 caracteres.</p>}
          <button className="btn-primary w-full py-2.5">Salvar</button></form>)}
      <p className="text-center"><Link href="/login" className="btn-link text-sm">Ir para o login</Link></p>
    </Cartao>
  );
}
