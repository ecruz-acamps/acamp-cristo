import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { cruzar, filtrar } from "@/lib/cruzamento.mjs";
import { redirect } from "next/navigation";
import { Tabela, TD, Titulo } from "../../ui";

const FILTROS = [["serviram", "Estão / serviram na missão alvo"], ["fora", "Ainda NÃO estão na missão alvo"], ["nunca", "Nunca serviram (e não estão na alvo)"]];

export default async function Cruzamentos({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!pode(permissoes, "quadrante.ver") && !pode(permissoes, "quadrante.editar")) redirect(`/${slug}`);
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const edicoes = await tx`select e.id::text, e.numero || 'º ' || m.rotulo as nome, e.modalidade from app.edicao e
      join app.modalidade m on m.valor = e.modalidade order by e.data_inicio desc nulls last, e.numero desc`;
    const alvo = edicoes.find((e) => e.id === sp.alvo) ?? edicoes[0];
    // origem padrão: a edição anterior da mesma modalidade
    const origem = edicoes.find((e) => e.id === sp.origem)
      ?? (alvo && (edicoes.filter((e) => e.modalidade === alvo.modalidade)[edicoes.filter((e) => e.modalidade === alvo.modalidade).findIndex((e) => e.id === alvo.id) + 1] ?? alvo));
    if (!alvo || !origem) return null;
    return { edicoes, alvo, origem,
      campistas: await tx`select p.pre_ficha_id::text as id, p.numero, f.nome_completo as nome, f.telefone as celular from app.participacao p
        join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${origem.id} order by p.numero nulls last, f.nome_completo`,
      servos: await tx`select pe.nome, pe.celular, s.edicao_id::text as "missaoId", e.numero || 'º ' || m.rotulo as "missaoNome", s.status,
          e.encerrada_em is not null as encerrada, t.nome as setor, s.funcao, s.confirmado
        from app.servo s join app.pessoa pe on pe.id = s.pessoa_id join app.setor t on t.id = s.setor_id
          join app.edicao e on e.id = s.edicao_id join app.modalidade m on m.valor = e.modalidade`,
    };
  });
  if (!d) return <div data-tela><Titulo texto="Cruzamentos" sub="Nenhuma missão disponível." /></div>;
  const filtro = FILTROS.some(([v]) => v === sp.filtro) ? sp.filtro! : "nunca";
  const linhas = cruzar([...d.campistas], [...d.servos], d.alvo.id);
  const resultado = filtrar(linhas, filtro);
  const seletor = (nome: string, rotulo: string, valor: string) => (
    <label className="text-sm"><span className="block text-xs text-[var(--ink-soft)]/70 mb-1">{rotulo}</span>
      <select name={nome} defaultValue={valor} className="input text-sm w-56">{d.edicoes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
  );
  return (
    <div data-tela>
      <Titulo texto="Cruzamentos" sub="Cruza os campistas de uma missão com os servos de todas as missões. O casamento é pelo nome; celular igual ou nome parecido aparecem só como aviso." />
      <form className="flex flex-wrap items-end gap-3 mb-6">
        {seletor("origem", "Campistas da missão", d.origem.id)}
        {seletor("alvo", "Missão alvo (servos)", d.alvo.id)}
        <label className="text-sm"><span className="block text-xs text-[var(--ink-soft)]/70 mb-1">Mostrar</span>
          <select name="filtro" defaultValue={filtro} className="input text-sm w-80">{FILTROS.map(([v, r]) => <option key={v} value={v}>{r} ({filtrar(linhas, v).length})</option>)}</select></label>
        <button className="btn-primary px-4 py-2 text-sm">Cruzar</button>
      </form>
      <Tabela titulo={`${resultado.length} de ${d.campistas.length} campistas de ${d.origem.nome}`} colunas={["Ficha", "Nome", "Celular", "Na missão alvo", "Já serviu em", "Avisos"]}>
        {resultado.map((l) => {
          const fone = String(l.campista.celular ?? "").replace(/\D/g, "");
          return (
            <tr key={l.campista.id}>
              <td className={`${TD} font-mono`}>{l.campista.numero ?? "—"}</td>
              <td className={TD}>{l.campista.nome}</td>
              <td className={TD}>{fone.length >= 10 ? <a href={`https://wa.me/55${fone}`} target="_blank" rel="noopener noreferrer" className="btn-link">{l.campista.celular}</a> : l.campista.celular || "—"}</td>
              <td className={TD}>{l.noAlvo ? `${l.noAlvo.setor} / ${l.noAlvo.funcao} — ${l.noAlvo.status === "ATIVO" ? (l.noAlvo.confirmado ? "confirmado" : "ativo") : l.noAlvo.status.toLowerCase()}` : "—"}</td>
              <td className={`${TD} text-xs`}>{l.outrasMissoes.map((o: any) => `${o.missaoNome}: ${o.setor}`).join(", ") || "—"}</td>
              <td className={`${TD} text-xs text-[var(--signal)]`}>{[l.recusouAntes && "já recusou/desistiu antes", l.avisoTelefone && `mesmo celular de ${l.avisoTelefone}`, l.avisoParecido && `nome parecido: ${l.avisoParecido}`].filter(Boolean).join(" · ")}</td>
            </tr>
          );
        })}
        {!resultado.length && <tr><td colSpan={6} className={`${TD} text-[var(--ink-soft)]/40`}>Nenhum registro.</td></tr>}
      </Tabela>
    </div>
  );
}
