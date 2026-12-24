import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { entrar } from "@/lib/auth";
import { enderecoRetorno, provedores } from "@/lib/sso.mjs";
import { Faixa } from "../faixa";

async function acao(dados: FormData) {
  "use server";
  const r = await entrar(String(dados.get("email")).trim().toLowerCase(), String(dados.get("senha")), String(dados.get("codigo") ?? ""));
  redirect(r === "ok" ? "/" : `/login?erro=${r === "externo" ? "admin" : "1"}`);
}

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  // por HTTP fora da própria máquina o navegador descarta o cookie "secure" e o login volta para cá sem aviso
  const h = await headers();
  const semCookie = process.env.COOKIE_INSEGURO !== "1" && h.get("x-forwarded-proto") !== "https"
    && !/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(h.get("host") ?? "");
  const externos = provedores().filter((x) => enderecoRetorno(x.id));
  return (
    <main data-tela className="!max-w-none min-h-screen flex items-center justify-center p-4 bg-ink relative overflow-hidden">
      <svg aria-hidden viewBox="0 0 400 400" className="absolute w-[600px] h-[600px] opacity-[0.08] pointer-events-none">
        {Array.from({ length: 24 }, (_, i) => {
          const g = (i / 24) * Math.PI * 2;
          return <line key={i} x1="200" y1="200" x2={(200 + Math.cos(g) * 190).toFixed(2)} y2={(200 + Math.sin(g) * 190).toFixed(2)} stroke="var(--brass-bright)" strokeWidth="1.5" />;
        })}
        <circle cx="200" cy="200" r="60" fill="none" stroke="var(--brass-bright)" strokeWidth="2" />
      </svg>
      <form action={acao} className="relative bg-card rounded-lg shadow-2xl p-8 pt-9 w-full max-w-sm space-y-5 border border-line overflow-hidden">
        <Faixa className="absolute inset-x-0 top-0 !h-1.5" />
        <div className="text-center">
          <h1 className="font-display text-3xl text-ink">Acamp Cristo</h1>
          <p className="text-xs uppercase tracking-[0.25em] text-sky mt-1">Movimento Campista</p>
        </div>
        {semCookie && <p className="text-signal text-sm">O login não vai funcionar neste endereço sem HTTPS. No servidor, rode <code>./instalar.sh --rede</code>.</p>}
        <div className="space-y-3">
          <input name="email" type="email" required placeholder="E-mail" autoComplete="username" className="input" />
          <input name="senha" type="password" required placeholder="Senha" autoComplete="current-password" className="input" />
          <input name="codigo" inputMode="text" autoComplete="one-time-code" maxLength={20} placeholder="Código (se usa duas etapas)" aria-label="Código de duas etapas" className="input" />
        </div>
        {erro && <p className="text-signal text-sm">{
          erro === "admin" ? "Administradores entram pelo botão da conta Google ou Microsoft, abaixo."
          : erro === "externo" ? "Não foi possível entrar por essa conta. O e-mail dela precisa ser o mesmo cadastrado no sistema."
          : "Não foi possível entrar. Confira os dados ou aguarde 15 minutos."}</p>}
        <button className="btn-primary w-full py-2.5">Entrar</button>
        {externos.map((x) => <a key={x.id} href={`/api/sso/${x.id}`} className="qd-btn qd-btn-ghost w-full justify-center text-sm">Entrar com {x.nome}</a>)}
        <p className="text-center"><Link href="/esqueci" className="btn-link text-sm">Esqueci minha senha</Link></p>
      </form>
    </main>
  );
}
