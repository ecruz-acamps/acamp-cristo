import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { salvar } from "./acoes";
import { Campos } from "./formulario";

export default async function Pessoas({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; erro?: string }>;
}) {
  const { slug } = await params;
  const { q = "", erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  const termo = q.trim(), busca = `%${termo.replace(/[\\%_]/g, "\\$&")}%`;
  const pessoas = await noContexto(contaId, acampamento.id, (tx) => tx`select p.id, p.nome, p.cidade, p.bloqueada_em,
      to_char(app.geladeira_ate(p.id), 'DD/MM/YYYY') as gelo, (select count(*)::int from app.servo s where s.pessoa_id = p.id) as missoes
    from app.pessoa p where ${termo === ""} or p.nome ilike ${busca} or p.celular ilike ${busca}
    order by ${termo ? tx`p.nome` : tx`missoes desc, p.nome`} limit ${termo ? 200 : 30}`);
  const th = "text-left px-4 py-2", td = "px-4 py-2";
  return (
    <div data-tela>
      <h1 className="page-title mb-2">Pessoas</h1>
      <p className="text-sm text-[var(--ink-soft)]/70 mb-6">Busca em todas as missões. Sem busca, mostra os servos com mais participações.</p>
      {erro && <p role="alert" className="card p-3 mb-4 text-sm text-[var(--signal)]">Não foi possível salvar. Confira os campos.</p>}
      <form className="flex flex-wrap gap-3 mb-6">
        <input name="q" defaultValue={q} placeholder="Buscar por nome ou celular" className="input text-sm w-full sm:w-72" />
        <button className="btn-primary px-4 py-2 text-sm">Buscar</button>
      </form>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="qd-thead"><tr><th className={th}>Nome</th><th className={th}>Cidade</th><th className="text-right px-4 py-2">Missões</th><th className={th}></th></tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {pessoas.map((p) => (
                <tr key={p.id}>
                  <td className={td}>
                    {p.nome}
                    {p.bloqueada_em && <span className="ml-2 whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-[0.65rem] font-semibold text-red-800">⛔ bloqueado</span>}
                    {p.gelo && <span className="ml-2 whitespace-nowrap rounded-full bg-sky-100 px-2 py-0.5 text-[0.65rem] font-semibold text-sky-900">🧊 até {p.gelo}</span>}
                  </td>
                  <td className={td}>{p.cidade || "—"}</td>
                  <td className="px-4 py-2 text-right font-mono">{p.missoes}</td>
                  <td className="px-4 py-2 text-right"><Link href={`/${slug}/pessoas/${p.id}`} className="btn-link">Ficha</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pessoas.length === 0 && <p className="text-[var(--ink-soft)]/60 p-4">Ninguém encontrado com esse nome.</p>}
      </div>
      {pode(permissoes, "quadrante.editar") && (
        <details className="card p-4 mt-6">
          <summary className="cursor-pointer font-medium text-sm">+ Cadastrar pessoa</summary>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" action={salvar.bind(null, slug, null)}>
            <Campos />
            <button className="btn-primary px-4 py-2 text-sm justify-self-start sm:col-span-2">Cadastrar</button>
          </form>
        </details>
      )}
    </div>
  );
}
