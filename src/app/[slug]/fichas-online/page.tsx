import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export default async function Edicoes({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const lista = await noContexto(contaId, acampamento.id, (tx) => tx`select e.id, e.numero, e.ficha_aberta, m.rotulo from app.edicao e
    join app.modalidade m on m.valor = e.modalidade where e.encerrada_em is null order by m.ordem, e.numero desc`);
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Fichas online</h1>
    <ul>{lista.map((e) => <li key={e.id}><Link href={`/${slug}/fichas-online/${e.id}`}>{e.numero}º {e.rotulo}</Link>{e.ficha_aberta ? " (aberta)" : " (fechada)"}</li>)}</ul>
    {!lista.length && <p>Nenhuma edição aberta.</p>}
  </>);
}
