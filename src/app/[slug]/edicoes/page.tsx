import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { criar, mover } from "./acoes";
import { Aviso, Tabela, TD, Titulo } from "../../ui";

export default async function Edicoes({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  const { edicoes, modalidades } = await noContexto(contaId, acampamento.id, async (tx) => ({
    edicoes: await tx`select e.id, e.numero, m.rotulo, e.data_inicio::text as inicio, e.encerrada_em,
      (select count(*) from app.participacao p where p.edicao_id = e.id) as total
      from app.edicao e join app.modalidade m on m.valor = e.modalidade order by (e.encerrada_em is not null), e.ordem nulls first, m.ordem, e.numero desc`,
    modalidades: await tx`select valor, rotulo from app.modalidade order by ordem`,
  }));
  const rotulo = "block text-sm font-medium";
  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto="Edições (missões)" sub="Cada edição tem o próprio quadrante, fichas e tribos." />
      {erro && <Aviso erro>Não foi possível criar. Esse número já existe nesta modalidade?</Aviso>}
      <Tabela colunas={["Edição", "Início", "Pessoas", "Situação", "Ordem"]}>
        {edicoes.map((e) => (
          <tr key={e.id}>
            <td className={TD}><Link href={`/${slug}/edicoes/${e.id}`} className="font-medium hover:underline">{e.numero}º {e.rotulo}</Link></td>
            <td className={TD}>{e.inicio?.split("-").reverse().join("/") ?? "—"}</td>
            <td className={`${TD} font-mono`}>{e.total}</td>
            <td className={TD}><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.encerrada_em ? "bg-gray-200 text-gray-700" : "bg-green-100 text-green-800"}`}>{e.encerrada_em ? "Encerrada" : "Aberta"}</span></td>
            <td className={`${TD} whitespace-nowrap`}>{pode(permissoes, "prefichas.editar") && (
              <form action={mover.bind(null, slug)} className="flex gap-1"><input type="hidden" name="id" value={e.id} />
                <button name="passo" value="-1" aria-label={`Subir ${e.numero}º ${e.rotulo}`} className="qd-btn-ghost text-sm px-2">↑</button>
                <button name="passo" value="1" aria-label={`Descer ${e.numero}º ${e.rotulo}`} className="qd-btn-ghost text-sm px-2">↓</button></form>)}</td>
          </tr>
        ))}
      </Tabela>
      {pode(permissoes, "prefichas.editar") && (
        <div className="card p-4">
          <h2 className="font-medium text-[var(--ink)] mb-3">Nova edição</h2>
          <form className="grid gap-3 sm:grid-cols-4" action={criar.bind(null, slug)}>
            <label className={rotulo}>Modalidade<select name="modalidade" className="input mt-1">{modalidades.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}</select></label>
            <label className={rotulo}>Número<input name="numero" type="number" min={1} required className="input mt-1" /></label>
            <label className={rotulo}>Início<input name="inicio" type="date" className="input mt-1" /></label>
            <label className={rotulo}>Fim<input name="fim" type="date" className="input mt-1" /></label>
            <label className="flex items-center gap-2 text-sm sm:col-span-4"><input type="checkbox" name="passada" /> Já aconteceu: criar encerrada, para registrar quem fez</label>
            <button className="btn-primary px-4 py-2 text-sm justify-self-start">Criar</button>
          </form>
        </div>
      )}
    </div>
  );
}
