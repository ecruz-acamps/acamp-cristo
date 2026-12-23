import { redirect } from "next/navigation";
import { entrar } from "@/lib/auth";

async function acao(dados: FormData) {
  "use server";
  const ok = await entrar(String(dados.get("email")).trim().toLowerCase(), String(dados.get("senha")));
  redirect(ok ? "/" : "/login?erro=1");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (<>
    <h1>Acamp Cristo</h1>
    <form className="col" action={acao}>
      <input name="email" type="email" placeholder="E-mail" autoComplete="username" required />
      <input name="senha" type="password" placeholder="Senha" autoComplete="current-password" required />
      <button>Entrar</button>
    </form>
    {erro && <p className="erro">Não foi possível entrar. Confira os dados ou aguarde 15 minutos.</p>}
  </>);
}
