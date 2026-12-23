import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Formulario } from "./formulario";

export const metadata = { title: "Inscrição para servir", robots: { index: false, follow: false } };

export default async function Pagina({ params }: { params: Promise<{ slug: string; codigo: string }> }) {
  const { slug, codigo } = await params;
  const [{ info }] = await db()`select app.servir_publico(${slug}, ${codigo}) as info`;
  if (!info) notFound();
  return (<>
    <p>{info.acampamento}</p>
    <h1>Quero servir · {info.edicao}</h1>
    {info.datas && <p>Datas: <strong>{info.datas}</strong></p>}
    {info.aberto ? <Formulario slug={slug} codigo={codigo} perguntas={info.perguntas} /> : <p>As inscrições estão encerradas no momento.</p>}
  </>);
}
