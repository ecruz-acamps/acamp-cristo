import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { criar } from "./acoes";

export default async function Edicoes({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  const { edicoes, modalidades } = await noContexto(contaId, acampamento.id, async (tx) => ({
    edicoes: await tx`select e.id, e.numero, m.rotulo, e.data_inicio::text as inicio, e.encerrada_em,
      (select count(*) from app.participacao p where p.edicao_id = e.id) as total
      from app.edicao e join app.modalidade m on m.valor = e.modalidade order by m.ordem, e.numero desc`,
    modalidades: await tx`select valor, rotulo from app.modalidade order by ordem`,
  }));
  return (<>
    <p><Link href={`/${slug}`}>← {acampamento.nome}</Link></p>
    <h1>Edições e tribos</h1>
    <table><thead><tr><th>Edição</th><th>Início</th><th>Pessoas</th><th>Situação</th></tr></thead>
      <tbody>{edicoes.map((e) => <tr key={e.id}><td><Link href={`/${slug}/edicoes/${e.id}`}>{e.numero}º {e.rotulo}</Link></td>
        <td>{e.inicio?.split("-").reverse().join("/")}</td><td>{e.total}</td><td>{e.encerrada_em ? "Encerrada" : "Aberta"}</td></tr>)}</tbody></table>
    {pode(permissoes, "prefichas.editar") && (<>
      <h2>Nova edição</h2>
      <form className="col" action={criar.bind(null, slug)}>
        <label>Modalidade<select name="modalidade">{modalidades.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}</select></label>
        <label>Número<input name="numero" type="number" min={1} required /></label>
        <label>Início<input name="inicio" type="date" /></label>
        <label>Fim<input name="fim" type="date" /></label>
        <button>Criar</button>
        {erro && <span className="erro">Não foi possível criar. Esse número já existe nesta modalidade?</span>}
      </form>
    </>)}
  </>);
}
