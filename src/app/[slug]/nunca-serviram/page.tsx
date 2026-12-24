import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { nuncaServiram } from "@/lib/nunca-serviram.mjs";
import { pode } from "@/lib/permissoes.mjs";
import { Abas, Tabela, TD, Titulo } from "../../ui";

const FILTROS = [["", "Todos"], ["nunca", "Nunca chamados"], ["chamados", "Chamados, mas não serviram"]];
const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default async function NuncaServiram({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ tipo?: string; filtro?: string; q?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!pode(permissoes, "quadrante.ver") && !pode(permissoes, "quadrante.editar")) redirect(`/${slug}`);
  const filtro = FILTROS.some(([v]) => v === sp.filtro) ? sp.filtro! : "";
  const q = (sp.q ?? "").trim().slice(0, 80);

  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const tipos = await tx`select valor, rotulo, regra from app.modalidade order by ordem`;
    const tipo = tipos.find((t) => t.valor === sp.tipo) ?? tipos.find((t) => t.regra === "senior") ?? tipos[0];
    if (!tipo) return null;
    return {
      tipos, tipo,
      campistas: await tx`select f.id::text as ficha, f.nome_completo as nome, f.dados->>'cpf' as cpf, f.telefone, f.cidade,
          e.id::text as edicao, e.numero, e.encerrada_em is not null as encerrada, n.nome as nucleo, t.nome as tribo
        from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id join app.edicao e on e.id = p.edicao_id
          left join app.nucleo n on n.id = p.nucleo_id left join app.tribo t on t.id = p.tribo_id
        where e.modalidade = ${tipo.valor} order by e.numero desc, f.nome_completo`,
      pessoas: await tx`select id::text, nome, cpf, celular, pre_ficha_id::text, bloqueada_em, app.geladeira_ate(id)::text as geladeira from app.pessoa`,
      servicos: await tx`select pessoa_id::text, status, missao, encerrada from app.servicos_de_todos()`,
    };
  });
  if (!d) return <div data-tela><Titulo texto="Nunca serviram" sub="Nenhuma modalidade cadastrada." /></div>;

  const busca = semAcento(q);
  const lista = nuncaServiram([...d.campistas], [...d.pessoas], [...d.servicos]).filter((r) =>
    (!filtro || (filtro === "chamados") === r.chamado) && (!busca || semAcento(`${r.nome} ${r.nucleo ?? ""}`).includes(busca)));
  const grupos = new Map<string, typeof lista>();
  for (const r of lista) grupos.set(r.edicao, [...(grupos.get(r.edicao) ?? []), r]);
  const url = (extra: Record<string, string>) => `?${new URLSearchParams(Object.entries({ tipo: d.tipo.valor, filtro, q, ...extra }).filter(([, v]) => v))}`;

  return (
    <div data-tela className="max-w-5xl">
      <Titulo texto="Nunca serviram" sub="Quem foi campista e nunca serviu (serviu = ficou como servo até a missão ser encerrada), separado pelo acampamento em que foi campista. A pessoa é achada pela ficha, pelo CPF ou, sem CPF, pelo nome." />
      <Abas atual={d.tipo.valor} itens={d.tipos.map((t) => [t.valor, t.rotulo, url({ tipo: t.valor })])} />
      <Abas atual={filtro} itens={FILTROS.map(([v, r]) => [v, r, url({ filtro: v })])} />
      <form className="flex flex-wrap gap-2 mb-4 text-sm" role="search">
        <input type="hidden" name="tipo" value={d.tipo.valor} />
        {filtro && <input type="hidden" name="filtro" value={filtro} />}
        <input name="q" defaultValue={q} aria-label="Buscar" placeholder="Buscar por nome ou núcleo" className="input w-full sm:w-72" />
        <button className="btn-primary px-4 py-2">Buscar</button>
        {q && <Link href={url({ q: "" })} className="btn-link self-center">Limpar</Link>}
      </form>
      <p className="text-sm mb-4"><strong>{lista.length}</strong> {lista.length === 1 ? "pessoa" : "pessoas"} em {grupos.size} {grupos.size === 1 ? "acampamento" : "acampamentos"}.</p>
      <div className="space-y-3">
        {[...grupos.values()].map((g, i) => (
          <details key={g[0].edicao as string} open={i === 0 || !!q} className="card overflow-hidden">
            <summary className="cursor-pointer px-4 py-3 font-medium">{g[0].numero as number}º {d.tipo.rotulo} <span className="font-normal opacity-70">({g.length})</span>
              {!g[0].encerrada && <span className="ml-2 text-xs font-normal opacity-70">missão ainda não encerrada: ainda não podem servir</span>}</summary>
            <Tabela colunas={["Nome", "Núcleo", "Celular", "Tribo", "Situação"]}>
              {g.map((r) => {
                const celular = String(r.pessoa?.celular || r.telefone || "");
                const fone = celular.replace(/\D/g, "");
                return (
                  <tr key={r.ficha as string}>
                    <td className={TD}>
                      {r.pessoa ? <Link href={`/${slug}/pessoas/${r.pessoa.id}`} className="btn-link">{r.nome as string}</Link> : r.nome as string}
                      {r.pessoa?.bloqueada_em && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[0.65rem] font-semibold text-red-800">bloqueado</span>}
                      {r.pessoa?.geladeira && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-[0.65rem] font-semibold text-sky-900">geladeira até {String(r.pessoa.geladeira).split("-").reverse().join("/")}</span>}
                      {r.cidade && <span className="block text-xs opacity-60">{r.cidade as string}</span>}
                    </td>
                    <td className={TD}>{(r.nucleo as string) || "—"}</td>
                    <td className={`${TD} whitespace-nowrap`}>{fone.length >= 10 ? <a href={`https://wa.me/${fone.startsWith("55") && fone.length > 11 ? fone : `55${fone}`}`} target="_blank" rel="noopener noreferrer" className="btn-link">{celular}</a> : celular || "—"}</td>
                    <td className={TD}>{(r.tribo as string) || "—"}</td>
                    <td className={`${TD} text-xs`}>
                      {!r.chamado && <span className="opacity-70">Nunca chamado(a)</span>}
                      {r.servindo.length > 0 && <span className="block text-green-700">Servindo agora: {r.servindo.join(", ")}</span>}
                      {r.recusou.length > 0 && <span className="block text-[var(--signal)]">Recusou: {r.recusou.join(", ")}</span>}
                      {r.desistiu.length > 0 && <span className="block text-[var(--signal)]">Desistiu: {r.desistiu.join(", ")}</span>}
                    </td>
                  </tr>
                );
              })}
            </Tabela>
          </details>
        ))}
        {!lista.length && <p className="text-sm opacity-60">Ninguém encontrado.</p>}
      </div>
    </div>
  );
}
