import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export default async function Servos({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar", "quadrante.setor"]);
  const edicoes = await noContexto(contaId, acampamento.id, (tx) => tx`select e.id, e.numero, m.rotulo, e.encerrada_em
    from app.edicao e join app.modalidade m on m.valor = e.modalidade order by (e.encerrada_em is not null), m.ordem, e.numero desc`);
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Quadrante de servos</h1>
    <ul>{edicoes.map((e) => <li key={e.id}><Link href={`/${slug}/servos/${e.id}`}>{e.numero}º {e.rotulo}</Link>{e.encerrada_em ? " (encerrada)" : ""}</li>)}</ul>
    {!edicoes.length && <p>Crie a primeira edição em Edições e tribos.</p>}
  </>);
}
