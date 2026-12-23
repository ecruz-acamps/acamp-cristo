import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { STATUS } from "@/lib/prefichas.mjs";
import { acao } from "../acoes";

export default async function Edicao({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, id } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.*, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return {
      e,
      tribos: await tx`select id, nome, cor from app.tribo order by nome`,
      pessoas: await tx`select f.id, f.nome_completo as nome, f.dados->>'sexo' as sexo, f.status, p.tribo_id
        from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${id} order by f.nome_completo`,
      candidatos: await tx`select f.id, f.nome_completo as nome, f.status, p.posicao from app.pre_ficha f
        left join app.posicoes() p on p.id = f.id
        where f.modalidade = ${e.modalidade} and f.status in ('aguardando','em_contato','confirmado')
          and not exists (select 1 from app.participacao x join app.edicao y on y.id = x.edicao_id
                          where x.pre_ficha_id = f.id and y.encerrada_em is null)
        order by (f.status = 'confirmado') desc, p.posicao`,
    };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "prefichas.editar") && !d.e.encerrada_em;
  const enviar = acao.bind(null, slug, id);
  const contar = (lista: typeof d.pessoas[number][]) =>
    `${lista.length} (${lista.filter((p) => p.sexo === "masculino").length} H, ${lista.filter((p) => p.sexo === "feminino").length} M)`;
  return (<>
    <p><Link href={`/${slug}/edicoes`}>← Edições</Link></p>
    <h1>{d.e.numero}º {d.e.rotulo}</h1>
    <p>{d.e.encerrada_em ? "Encerrada" : "Aberta"} · {contar([...d.pessoas])}</p>
    {erro && <p className="erro">{erro === "trava" ? "Trava de separação: há alguém nessa tribo de quem a pessoa deve ficar separada." : "Não foi possível aplicar. Atualize a página e confira."}</p>}
    <p><Link href={`/${slug}/tribos/${id}`}>Sorteio, líderes e travas</Link> · <Link href={`/${slug}/fichas/${id}`}>Fichas dos neocampistas</Link></p>
    <ul>{d.tribos.map((t) => <li key={t.id}><span className="cor" style={{ background: t.cor }} /> {t.nome}: {contar(d.pessoas.filter((p) => p.tribo_id === t.id))}</li>)}
      <li>Sem tribo: {contar(d.pessoas.filter((p) => !p.tribo_id))}</li></ul>
    <table><thead><tr><th>Nome</th><th>Tribo</th><th /></tr></thead><tbody>{d.pessoas.map((p) => (
      <tr key={p.id}>
        <td><Link href={`/${slug}/prefichas/${p.id}`}>{p.nome}</Link></td>
        <td>{editar ? (
          <form action={enviar}><input type="hidden" name="acao" value="tribo" /><input type="hidden" name="ficha" value={p.id} />
            <select key={p.tribo_id ?? ""} name="tribo" defaultValue={p.tribo_id ?? ""}><option value="">—</option>{d.tribos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>{" "}
            <button>OK</button></form>
        ) : d.tribos.find((t) => t.id === p.tribo_id)?.nome ?? "—"}</td>
        <td>{editar && <form action={enviar}><input type="hidden" name="acao" value="retirar" /><input type="hidden" name="ficha" value={p.id} /><button>Retirar</button></form>}</td>
      </tr>))}</tbody></table>
    {editar && (<>
      <h2>Incluir pessoa</h2>
      <form className="col" action={enviar}><input type="hidden" name="acao" value="incluir" />
        <select name="ficha" required><option value="">Selecione</option>{d.candidatos.map((c) =>
          <option key={c.id} value={c.id}>{c.nome} — {STATUS[c.status]}{c.posicao ? ` (${c.posicao}º da fila)` : ""}</option>)}</select>
        <button>Incluir</button></form>
      <h2>Encerrar edição</h2>
      <form className="col" action={enviar}><input type="hidden" name="acao" value="encerrar" />
        <label className="termo"><input type="checkbox" name="confirmo" required /> Todos os confirmados passam a “Já participou”. Não dá para reabrir.</label>
        <button>Encerrar</button></form>
    </>)}
  </>);
}
