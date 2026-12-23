import Link from "next/link";
import type { TransactionSql } from "postgres";
import { acaoCasal } from "./casal-acoes";
import { TD } from "../../../ui";

export async function carregarCasal(tx: TransactionSql, id: string) {
  const [f] = await tx`select f.conjuge_id::text as conjuge_id, c.nome_completo as conjuge, app.preferencia_ativa(f.id) as ativa,
      exists (select 1 from app.certidao x where x.pre_ficha_id = f.id) as certidao
    from app.pre_ficha f left join app.pre_ficha c on c.id = f.conjuge_id where f.id = ${id}`;
  if (!f) return null;
  // sugere fichas que batem com o que a pessoa declarou (CPF, celular ou nome) ou que declararam ela
  const sugestoes = f.conjuge_id ? [] : await tx`select o.id::text, o.nome_completo as nome from app.pre_ficha f join app.pre_ficha o on o.id <> f.id
    where f.id = ${id} and o.conjuge_id is null and (
      (f.dados->>'conjuge_cpf' <> '' and o.dados->>'cpf' = f.dados->>'conjuge_cpf')
      or regexp_replace(coalesce(f.dados->>'conjuge_telefone',''), '[^0-9]', '', 'g') = nullif(regexp_replace(o.telefone, '[^0-9]', '', 'g'), '')
      or app.chave_local(o.nome_completo) = app.chave_local(f.dados->>'conjuge_nome')
      or app.chave_local(o.dados->>'conjuge_nome') = app.chave_local(f.nome_completo)) limit 10`;
  return {
    f, sugestoes,
    preferencias: await tx`select id::text, modalidade, numero, edicoes, origem, conjuge_nome, observacao, revogada_em, motivo_revogacao
      from app.preferencia where pre_ficha_id = ${id} order by criada_em desc`,
    modalidades: await tx`select valor, rotulo from app.modalidade where ativa order by ordem`,
  };
}

export function Conjuge({ slug, id, dados, editar }: { slug: string; id: string; dados: Awaited<ReturnType<typeof carregarCasal>>; editar: boolean }) {
  if (!dados) return null;
  const { f, sugestoes, preferencias, modalidades } = dados;
  const acao = acaoCasal.bind(null, slug, id);
  const tipo = (v: string) => <input type="hidden" name="acao" value={v} />;
  return (
    <div className="card p-4 mb-6 space-y-3 text-sm">
      <h2 className="font-semibold text-[var(--ink)]">Cônjuge e preferência</h2>
      {f.ativa && <p className="font-medium text-[#8a6616]">★ Preferência ativa: {f.ativa}.</p>}
      {f.certidao && <p><a className="btn-link" href={`/${slug}/prefichas/${id}/certidao`}>Baixar certidão de casamento</a></p>}
      {f.conjuge_id ? (
        <div className="flex flex-wrap items-center gap-3"><span>Ligado(a) a <Link className="btn-link" href={`/${slug}/prefichas/${f.conjuge_id}`}>{f.conjuge}</Link></span>
          {editar && <form action={acao}>{tipo("desligar")}<button className="btn-danger-link">Desfazer vínculo</button></form>}</div>
      ) : !sugestoes.length ? <p className="text-[var(--ink-soft)]/70">Sem cônjuge ligado e nenhuma ficha parecida com o informado.</p> : editar && (
        <form className="flex flex-wrap gap-2" action={acao}>{tipo("ligar")}
          <select name="outro" required aria-label="Ficha do cônjuge" className="input w-full sm:w-80">{sugestoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
          <button className="btn-primary px-4 py-2">Ligar como cônjuge</button></form>
      )}
      {preferencias.length > 0 && <table className="w-full"><tbody>{preferencias.map((p) => (
        <tr key={p.id} className="border-t border-[var(--line)]">
          <td className={TD}>{p.conjuge_nome ?? "Cônjuge"} fez o {p.numero}º {modalidades.find((m) => m.valor === p.modalidade)?.rotulo ?? p.modalidade} (vale {p.edicoes} {p.edicoes === 1 ? "edição" : "edições"}, {p.origem})
            {p.observacao ? ` · ${p.observacao}` : ""}{p.revogada_em ? ` · revogada: ${p.motivo_revogacao}` : ""}</td>
          <td className={`${TD} text-right`}>{editar && !p.revogada_em && <form action={acao}>{tipo("revogar")}<input type="hidden" name="preferencia" value={p.id} /><button className="btn-danger-link">Revogar</button></form>}</td>
        </tr>))}</tbody></table>}
      {editar && (
        <details><summary className="btn-link cursor-pointer">Registrar preferência manual</summary>
          <form className="mt-2 flex flex-wrap gap-2" action={acao}>{tipo("manual")}
            <input name="nome" required maxLength={150} placeholder="Nome do cônjuge" aria-label="Nome do cônjuge" className="input w-56" />
            <select name="modalidade" required aria-label="Modalidade" className="input w-40">{modalidades.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}</select>
            <input name="numero" required inputMode="numeric" placeholder="Nº que fez" aria-label="Número que o cônjuge fez" className="input w-32" />
            <input name="observacao" maxLength={1000} placeholder="Observação" aria-label="Observação" className="input flex-1 min-w-48" />
            <button className="btn-primary px-4 py-2">Registrar</button></form>
        </details>
      )}
    </div>
  );
}
