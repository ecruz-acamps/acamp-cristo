import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { FichaPublica } from "./formulario";

export const metadata = { title: "Ficha de inscrição", robots: { index: false, follow: false } };

// Pública, sem login: entra com o nº e a contra-senha do cartão.
export default async function Pagina({ params }: { params: Promise<{ slug: string; codigo: string }> }) {
  const { slug, codigo } = await params;
  const [{ info }] = await db()`select app.ficha_publica(${slug}, ${codigo}) as info`;
  if (!info) notFound();
  return (<>
    <p>{info.acampamento}</p>
    <h1>Ficha de inscrição · {info.edicao}</h1>
    {info.aberta
      ? <FichaPublica slug={slug} codigo={codigo} termos={info.termos} valor={Number(info.valor).toFixed(2).replace(".", ",")} />
      : <p>A ficha online está fechada no momento. Fale com o seu núcleo.</p>}
  </>);
}
