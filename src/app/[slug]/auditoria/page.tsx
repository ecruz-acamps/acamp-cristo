import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { AREAS, nomeAcao } from "@/lib/auditoria.mjs";
import { Tabela, TD, Titulo } from "../../ui";

const POR_PAGINA = 100;
const dia = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : "");

export default async function Auditoria({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ area?: string; quem?: string; de?: string; ate?: string; p?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const area = sp.area && Object.hasOwn(AREAS, sp.area) ? sp.area : "", quem = /^[0-9a-f-]{36}$/.test(sp.quem ?? "") ? sp.quem! : "";
  const de = dia(sp.de), ate = dia(sp.ate), pagina = Math.max(1, Math.min(10000, Number(sp.p) || 1));
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    pessoas: await tx`select conta_id::text as id, nome from app.pessoa where conta_id is not null order by nome`,
    linhas: await tx`select a.id, a.acao, to_char(a.em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as em, a.detalhe,
        p.nome as autor, coalesce(alvo.nome, sp.nome, c.nome) as pessoa,
        coalesce(a.detalhe->>'email', a.detalhe->>'nome', a.detalhe->>'perfil', a.detalhe->>'cidade') as texto, f.nome_completo as ficha, e.numero || 'º ' || m.rotulo as edicao
      from app.auditoria a
      left join app.pessoa p on p.conta_id = a.conta_id
      left join app.pessoa alvo on alvo.id::text = a.detalhe->>'pessoa'
      left join app.servo s on s.id::text = a.detalhe->>'servo'
      left join app.pessoa sp on sp.id = s.pessoa_id
      left join app.candidato c on c.id::text = a.detalhe->>'candidato'
      left join app.pre_ficha f on f.id::text = a.detalhe->>'ficha'
      left join app.edicao e on e.id::text = a.detalhe->>'edicao'
      left join app.modalidade m on m.valor = e.modalidade
      where (${area} = '' or split_part(a.acao, '.', 1) = ${area})
        and (${quem} = '' or a.conta_id::text = ${quem})
        and (${de} = '' or a.em >= (nullif(${de}, '')::date)::timestamp at time zone 'America/Sao_Paulo')
        and (${ate} = '' or a.em < (nullif(${ate}, '')::date + 1)::timestamp at time zone 'America/Sao_Paulo')
      order by a.id desc limit ${POR_PAGINA + 1} offset ${(pagina - 1) * POR_PAGINA}`,
  }));
  const ir = (p: number) => `?${new URLSearchParams({ area, quem, de, ate, p: String(p) })}`;
  return (
    <div data-tela>
      <Titulo texto="Auditoria" sub="Quem fez o quê, e quando. Os registros não podem ser alterados nem apagados." />
      <form className="flex flex-wrap gap-3 mb-4 text-sm">
        <select name="area" defaultValue={area} aria-label="Área" className="input w-52"><option value="">Todas as áreas</option>{Object.entries(AREAS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
        <select name="quem" defaultValue={quem} aria-label="Quem" className="input w-52"><option value="">Todas as pessoas</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
        <label className="flex items-center gap-1">De <input type="date" name="de" defaultValue={de} className="input w-40" /></label>
        <label className="flex items-center gap-1">Até <input type="date" name="ate" defaultValue={ate} className="input w-40" /></label>
        <button className="btn-primary px-4 py-2">Filtrar</button>
      </form>
      <Tabela colunas={["Quando", "Quem", "O quê", "Sobre"]}>
        {d.linhas.slice(0, POR_PAGINA).map((l) => (
          <tr key={l.id}>
            <td className={`${TD} whitespace-nowrap text-xs`}>{l.em}</td>
            <td className={TD}>{l.autor ?? "—"}</td>
            <td className={TD}>{nomeAcao(l.acao)}</td>
            <td className={`${TD} text-xs`}>{[l.pessoa, l.ficha, l.texto, l.edicao].filter(Boolean).join(" · ") || "—"}</td>
          </tr>
        ))}
      </Tabela>
      {!d.linhas.length && <p className="text-sm text-[var(--ink-soft)]/60">Nenhum registro com esses filtros.</p>}
      <div className="flex gap-4 text-sm">
        {pagina > 1 && <Link className="btn-link" href={ir(pagina - 1)}>Mais recentes</Link>}
        {d.linhas.length > POR_PAGINA && <Link className="btn-link" href={ir(pagina + 1)}>Mais antigos</Link>}
      </div>
    </div>
  );
}
