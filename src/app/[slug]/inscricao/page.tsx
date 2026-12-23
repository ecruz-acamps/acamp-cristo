import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eu } from "@/lib/participante";
import { db, noContexto } from "@/lib/db";
import type { Modalidade } from "@/lib/prefichas.mjs";
import { Formulario } from "./formulario";

export default async function Inscricao({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [camp] = await db()`select * from app.publico(${slug})`;
  if (!camp) notFound();
  const conta = await eu(slug);
  // quem já está na fila cuida da pré-ficha pela conta
  if (conta && ["aguardando", "em_contato", "confirmado"].includes(conta.status ?? "")) redirect(`/${slug}/minha-conta`);
  const [ultima] = conta ? await db()`select app.part_dados(${slug}, ${conta.sessao}) as dados` : [];
  const inicial: Record<string, string> = conta ? { ...ultima?.dados, cpf: conta.cpf, email: ultima?.dados?.email ?? conta.email } : {};
  const { modalidades, termos, obrigatoria } = await noContexto("", camp.id, async (tx) => ({
    modalidades: [...await tx<Modalidade[]>`select valor, rotulo, regra, idade_min, idade_max, sexo from app.modalidade where ativa order by ordem`],
    termos: (await tx`select termos from app.acampamento`)[0].termos as string[],
    obrigatoria: (await tx`select conta_obrigatoria from app.acampamento`)[0].conta_obrigatoria as boolean,
  }));
  if (obrigatoria && !conta) redirect(`/${slug}/minha-conta`);
  return (<><h1>{camp.nome}</h1><h2>Pré-ficha</h2>
    <p><Link href={`/${slug}/minha-conta`}>{conta ? "Minha conta" : "Já tem conta? Entrar ou criar"}</Link></p>
    <Formulario slug={slug} modalidades={modalidades} termos={termos} inicial={inicial} /></>);
}
