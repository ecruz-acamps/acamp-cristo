import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import QRCode from "qrcode";
import { integracao } from "@/lib/whatsapp";
import { chaveLegivel, favorecidoLegivel, lerPix } from "@/lib/pix.mjs";
import { FichaPublica, type PixDaFicha } from "./formulario";

export const metadata = { title: "Ficha de inscrição", robots: { index: false, follow: false } };

// Pública, sem login: entra com o nº e a contra-senha do cartão.
export default async function Pagina({ params }: { params: Promise<{ slug: string; codigo: string }> }) {
  const { slug, codigo } = await params;
  const [{ info }] = await db()`select app.ficha_publica(${slug}, ${codigo}) as info`;
  if (!info) notFound();
  const [camp] = await db()`select * from app.publico(${slug})`;
  const c = await integracao(camp.id);
  const lido = c?.pix ? lerPix(c.pix) : null;
  const pix: PixDaFicha | null = lido?.ok ? {
    codigo: lido.pix.codigo, chave: chaveLegivel(lido.pix.chave), favorecido: favorecidoLegivel(lido.pix.favorecido), edicao: info.edicao,
    qr: `data:image/svg+xml;base64,${Buffer.from(await QRCode.toString(lido.pix.codigo, { type: "svg", margin: 1 })).toString("base64")}`,
    whatsapp: c?.wa_segredo ? c.wa_numero : null,
  } : null;
  return (<>
    <p>{info.acampamento}</p>
    <h1>Ficha de inscrição · {info.edicao}</h1>
    {info.aberta
      ? <FichaPublica pix={pix} slug={slug} codigo={codigo} termos={info.termos} valor={Number(info.valor).toFixed(2).replace(".", ",")} />
      : <p>A ficha online está fechada no momento. Fale com o seu núcleo.</p>}
  </>);
}
