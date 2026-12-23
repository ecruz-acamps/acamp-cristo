import { Tabela, TD, Titulo } from "../../ui";
import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export default async function Edicoes({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const lista = await noContexto(contaId, acampamento.id, (tx) => tx`select e.id, e.numero, e.ficha_aberta, m.rotulo from app.edicao e
    join app.modalidade m on m.valor = e.modalidade where e.encerrada_em is null order by e.ordem nulls first, m.ordem, e.numero desc`);
  return (
    <div data-tela className="max-w-2xl">
      <Titulo texto="Fichas online" />
      <Tabela colunas={["Edição", "Situação"]}>
        {lista.map((e) => <tr key={e.id}><td className={TD}><Link href={`/${slug}/fichas-online/${e.id}`} className="btn-link">{e.numero}º {e.rotulo}</Link></td><td className={TD}>{e.ficha_aberta ? "aberta" : "fechada"}</td></tr>)}
        {!lista.length && <tr><td colSpan={2} className={`${TD} text-[var(--ink-soft)]/60`}>Nenhuma edição aberta.</td></tr>}
      </Tabela>
    </div>
  );
}
