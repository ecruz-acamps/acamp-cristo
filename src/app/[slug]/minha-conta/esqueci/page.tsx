import Link from "next/link";
import { emailLigado } from "@/lib/email.mjs";
import { pedirRedefinicao } from "../acoes";

export default async function Esqueci({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ enviado?: string }> }) {
  const { slug } = await params;
  const { enviado } = await searchParams;
  return (<>
    <h1>Esqueci minha senha</h1>
    {!emailLigado() ? <p>A recuperação por e-mail ainda não foi configurada. Fale com o acampamento.</p>
      : enviado ? <p>Se houver uma conta com esses dados, o link chega no e-mail em alguns minutos. Confira também o spam.</p>
      : (<form className="col" action={pedirRedefinicao.bind(null, slug)}>
        <label>CPF ou e-mail<input name="login" required maxLength={200} /></label>
        <button>Enviar link</button>
      </form>)}
    <p><Link href={`/${slug}/minha-conta`}>Voltar</Link></p>
  </>);
}
