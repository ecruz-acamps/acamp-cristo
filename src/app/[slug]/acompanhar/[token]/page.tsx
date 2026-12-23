import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { resumo } from "@/lib/link";
import { atualizarContato } from "@/lib/acompanhamento";
import { sessaoParticipante, eu } from "@/lib/participante";
import { Situacao } from "../../situacao";

export const metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function Acompanhar({ params, searchParams }: {
  params: Promise<{ slug: string; token: string }>; searchParams: Promise<{ r?: string }>;
}) {
  const { slug, token } = await params;
  const { r } = await searchParams;
  const [f] = await db()`select * from app.acomp_ver(${slug}, ${resumo(token)})`;
  if (!f) notFound();
  const conta = await eu(slug);
  const aqui = `/${slug}/acompanhar/${token}`;

  async function salvar(dados: FormData) {
    "use server";
    redirect(`${aqui}?r=${(await atualizarContato(slug, resumo(token), dados)) ? "salvo" : "erro"}`);
  }
  async function desistir(dados: FormData) {
    "use server";
    if (dados.get("confirmo") === "on") await db()`select app.acomp_desistir(${slug}, ${resumo(token)})`;
    redirect(aqui);
  }
  async function guardar() {
    "use server";
    const s = await sessaoParticipante();
    const [x] = s ? await db()`select app.part_vincular(${slug}, ${s}, ${resumo(token)}) as ok` : [];
    redirect(x?.ok ? `/${slug}/minha-conta` : `${aqui}?r=conta`);
  }

  return (<>
    <h1>{f.acampamento}</h1>
    <Situacao f={f} r={r} salvar={salvar} desistir={desistir} />
    <h2>Conta</h2>
    {conta ? (conta.acesso === resumo(token) ? <p><Link href={`/${slug}/minha-conta`}>Ir para a minha conta</Link></p> : (
      <form className="col" action={guardar}>
        <button>Guardar esta pré-ficha na minha conta</button>
        {r === "conta" && <span className="erro">Não foi possível: o CPF da pré-ficha precisa ser o da sua conta.</span>}
      </form>
    )) : <p><Link href={`/${slug}/minha-conta`}>Criar uma conta ou entrar</Link> para acompanhar sem precisar deste link. Depois, volte aqui e guarde a pré-ficha.</p>}
  </>);
}
