import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { entrar } from "@/lib/auth";
import { Faixa } from "../faixa";

async function acao(dados: FormData) {
  "use server";
  const ok = await entrar(String(dados.get("email")).trim().toLowerCase(), String(dados.get("senha")));
  redirect(ok ? "/" : "/login?erro=1");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  // por HTTP fora da própria máquina o navegador descarta o cookie "secure" e o login volta para cá sem aviso
  const h = await headers();
  const semCookie = process.env.COOKIE_INSEGURO !== "1" && h.get("x-forwarded-proto") !== "https"
    && !/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(h.get("host") ?? "");
  return (<main className="entrada"><div><Faixa /><div className="conteudo">
    <img src="/logo.png" alt="Acampamento São Padre Pio" />
    <h1>Acamp Cristo</h1>
    <p className="lema">Movimento Campista</p>
    {semCookie && <p className="erro">O login não vai funcionar neste endereço sem HTTPS. No servidor, rode <code>./instalar.sh --rede</code>.</p>}
    <form className="col" action={acao}>
      <input name="email" type="email" placeholder="E-mail" autoComplete="username" required />
      <input name="senha" type="password" placeholder="Senha" autoComplete="current-password" required />
      <button>Entrar</button>
    </form>
    {erro && <p className="erro">Não foi possível entrar. Confira os dados ou aguarde 15 minutos.</p>}
  </div></div></main>);
}
