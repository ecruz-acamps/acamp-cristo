import Link from "next/link";
import { SENHA_MIN } from "@/lib/participante";
import { redefinir } from "../../acoes";

export const metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function Redefinir({ params, searchParams }: {
  params: Promise<{ slug: string; token: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, token } = await params;
  const { erro } = await searchParams;
  return (<>
    <h1>Criar senha nova</h1>
    {erro === "link" ? <p className="erro">Link inválido ou vencido. <Link href={`/${slug}/minha-conta/esqueci`}>Peça um novo</Link>.</p> : (
      <form className="col" action={redefinir.bind(null, slug, token)}>
        <label>Nova senha (mínimo {SENHA_MIN})<input name="senha" type="password" required minLength={SENHA_MIN} maxLength={200} autoComplete="new-password" /></label>
        {erro === "senha" && <span className="erro">A senha precisa ter de {SENHA_MIN} a 200 caracteres.</span>}
        <button>Salvar senha</button>
      </form>)}
  </>);
}
