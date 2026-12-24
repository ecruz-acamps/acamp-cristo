import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { ESTADOS_CIVIS, idadeEm } from "@/lib/prefichas.mjs";
import { cabemPara, paraRevisar } from "@/lib/modalidade.mjs";
import { trocarModalidade } from "../[id]/modalidade-acoes";
import { Aviso, Tabela, TD, Titulo } from "../../../ui";

export default async function Revisar({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ aviso?: string }>;
}) {
  const { slug } = await params;
  const { aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const { lista, modalidades } = await noContexto(contaId, acampamento.id, async (tx) => ({
    lista: await paraRevisar(tx),
    modalidades: await tx`select * from app.modalidade order by ordem`,
  }));
  const rotulo = (v: string) => modalidades.find((m) => m.valor === v)?.rotulo ?? v;
  return (
    <div data-tela>
      <Titulo texto="Revisar modalidade" sub={`${lista.length} ficha(s) com "revisar" nas observações. Ao alterar ou manter, a ficha sai da lista.`}>
        <Link href={`/${slug}/prefichas`} className="qd-btn qd-btn-ghost text-sm">← Fila</Link>
      </Titulo>
      {aviso && <Aviso erro>{aviso}</Aviso>}
      {!lista.length ? <p>Nenhuma ficha para revisar.</p> : (
        <Tabela colunas={["Nome", "Idade", "Estado civil", "Modalidade", "Cabe pela regra", "Observações", "Revisão"]}>
          {lista.map((f) => {
            const cabem = cabemPara(modalidades.filter((m) => m.ativa) as never as { regra: string; valor: string; rotulo: string }[], f);
            return (<tr key={f.id}>
              <td className={TD}><Link className="btn-link" href={`/${slug}/prefichas/${f.id}`}>{f.nome}</Link><br /><small>{f.cidade}/{f.uf}</small></td>
              <td className={TD}>{idadeEm(f.nascimento) ?? "—"}</td>
              <td className={TD}>{ESTADOS_CIVIS.find(([v]) => v === f.estado_civil)?.[1] ?? "—"}</td>
              <td className={TD}>{rotulo(f.modalidade)}</td>
              <td className={TD}>{cabem.map((m) => m.rotulo).join(", ") || "nenhuma"}</td>
              <td className={TD}>{f.observacao}</td>
              <td className={TD}>{podeAgirNaFila(permissoes) && (
                <form action={trocarModalidade.bind(null, slug, f.id, "revisar")} className="flex flex-wrap gap-2">
                  <select name="modalidade" aria-label={`Modalidade de ${f.nome}`} className="input !w-36" defaultValue={cabem[0]?.valor ?? f.modalidade}>
                    {!cabem.some((m) => m.valor === f.modalidade) && <option value={f.modalidade}>{rotulo(f.modalidade)} (atual)</option>}
                    {cabem.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}</select>
                  <button className="btn-primary px-3 py-1">Alterar</button>
                  <button name="manter" value={f.modalidade} className="btn-link">Manter</button>
                </form>)}</td>
            </tr>);
          })}
        </Tabela>)}
    </div>
  );
}
