import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { STATUS } from "@/lib/prefichas.mjs";

export default async function Fila({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ status?: string }>;
}) {
  const { slug } = await params;
  const { status } = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  const outro = status && status in STATUS && status !== "aguardando" && status !== "em_contato" ? status : null;
  const linhas = await noContexto(contaId, acampamento.id, (tx) => outro
    ? tx`select null as posicao, f.id, f.nome_completo, f.telefone, f.cidade, f.status, m.rotulo from app.pre_ficha f
         join app.modalidade m on m.valor = f.modalidade where f.status = ${outro} order by m.ordem, f.entrada_fila_em`
    : tx`select p.posicao, f.id, f.nome_completo, f.telefone, f.cidade, f.status, m.rotulo from app.pre_ficha f
         join app.posicoes() p on p.id = f.id join app.modalidade m on m.valor = f.modalidade order by m.ordem, p.posicao`);
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Pré-fichas</h1>
    <p>Formulário público: <Link href={`/${slug}/inscricao`}>/{slug}/inscricao</Link></p>
    <p><Link href="?">Fila</Link>{["confirmado", "participou", "desistiu", "retirado"].map((s) => <span key={s}> · <Link href={`?status=${s}`}>{STATUS[s]}</Link></span>)}</p>
    <table><thead><tr><th>Posição</th><th>Modalidade</th><th>Nome</th><th>Telefone</th><th>Cidade</th><th>Status</th></tr></thead>
      <tbody>{linhas.map((l) => <tr key={l.id}><td>{l.posicao ?? "—"}</td><td>{l.rotulo}</td>
        <td><Link href={`/${slug}/prefichas/${l.id}`}>{l.nome_completo}</Link></td><td>{l.telefone}</td><td>{l.cidade}</td><td>{STATUS[l.status]}</td></tr>)}</tbody></table>
    {!linhas.length && <p>Nenhuma pré-ficha aqui.</p>}
  </>);
}
