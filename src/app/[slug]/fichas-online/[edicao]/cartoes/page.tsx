import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { formatarSenha } from "@/lib/ficha-online.mjs";
import { Imprimir } from "../../imprimir";

export default async function Cartoes({ params }: { params: Promise<{ slug: string; edicao: string }> }) {
  const { slug, edicao } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.ficha_codigo, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e, fichas: await tx`select f.numero, f.contra_senha, n.nome as nucleo from app.ficha_online f join app.nucleo n on n.id = f.nucleo_id
      where f.edicao_id = ${edicao} and f.status = 'DISPONIVEL' order by n.nome, f.numero` } : null;
  });
  if (!d?.e.ficha_codigo) return (<><p><Link href={`/${slug}/fichas-online/${edicao}`}>← Voltar</Link></p><p>Abra a ficha online uma vez para gerar o endereço dos cartões.</p></>);
  const h = await headers();
  const link = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/${slug}/ficha/${d.e.ficha_codigo}`;
  return (<>
    <p className="naoimprime"><Link href={`/${slug}/fichas-online/${edicao}`}>← Voltar</Link> · <Imprimir /></p>
    <div className="cartoes">{d.fichas.map((f) => (
      <div className="cartao" key={f.numero}>
        <small>{acampamento.nome} · {d.e.numero}º {d.e.rotulo}</small>
        <p>Nº <strong>{f.numero}</strong> · Contra-senha <strong>{formatarSenha(f.contra_senha)}</strong></p>
        <small>Preencha em: {link}<br />Núcleo: {f.nucleo}</small>
      </div>))}</div>
    {!d.fichas.length && <p>Nenhum cartão sem preencher.</p>}
  </>);
}
