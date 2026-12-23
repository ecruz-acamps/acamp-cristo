import { notFound } from "next/navigation";
import { db, noContexto } from "@/lib/db";
import type { Modalidade } from "@/lib/prefichas.mjs";
import { Formulario } from "./formulario";

export default async function Inscricao({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [camp] = await db()`select * from app.publico(${slug})`;
  if (!camp) notFound();
  const { modalidades, termos } = await noContexto("", camp.id, async (tx) => ({
    modalidades: [...await tx<Modalidade[]>`select valor, rotulo, regra, idade_min, idade_max, sexo from app.modalidade where ativa order by ordem`],
    termos: (await tx`select termos from app.acampamento`)[0].termos as string[],
  }));
  return (<><h1>{camp.nome}</h1><h2>Pré-ficha</h2><Formulario slug={slug} modalidades={modalidades} termos={termos} /></>);
}
