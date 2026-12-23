import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { FUNCOES, montar, rotulo, type Linha } from "@/lib/coordenacao.mjs";
import { participacoes } from "@/lib/coordenacao-dados";
import { TD, Tabela, Titulo } from "../../ui";

export default async function Relatorio({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const f = Object.fromEntries(["tipo", "setor", "funcao", "q"].map((k) => [k, typeof sp[k] === "string" ? sp[k]!.slice(0, 80) : ""]));
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    partes: [...await participacoes(tx)],
    tipos: await tx`select valor, rotulo from app.modalidade order by ordem`,
    setores: await tx`select nome from app.setor order by ordem, nome`,
  }));
  const r = montar(d.partes, f);
  const busca = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const tabela = (titulo: string, linhas: Linha[], comSetor: boolean) => (
    <Tabela titulo={`${titulo} (${linhas.length} ${linhas.length === 1 ? "pessoa" : "pessoas"})`} colunas={["Nome", "Vezes", "Coord. · Aux. · Apoio", "Missões"]}>
      {linhas.map((l) => (<tr key={l.pessoaId} className="align-top">
        <td className={TD}><Link href={`/${slug}/pessoas/${l.pessoaId}`} className="btn-link">{l.nome}</Link></td><td className={`${TD} font-mono`}>{l.total}</td>
        <td className={`${TD} font-mono whitespace-nowrap`}>{l.porFuncao.COORDENADOR} · {l.porFuncao.AUXILIAR} · {l.porFuncao.APOIO}</td>
        <td className={TD}><div className="flex flex-wrap gap-1.5">{l.vezes.map((v, i) => <span key={i} className="rounded-full bg-[#eef1f8] px-2 py-0.5 text-xs">{v.missao}{comSetor ? ` · ${v.setor}` : ""} · <strong>{rotulo(v.funcao)}</strong></span>)}</div></td>
      </tr>))}
      {!linhas.length && <tr><td colSpan={4} className={`${TD} text-[var(--ink-soft)]/60`}>Ninguém encontrado com estes filtros.</td></tr>}
    </Tabela>);
  const campo = (nome: string, texto: string, opcoes: [string, string][], todos: string) => (
    <label>{texto}<select name={nome} defaultValue={f[nome]} className="input mt-1 block"><option value="">{todos}</option>{opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>);
  return (
    <div data-tela>
      <Titulo texto="Relatório de coordenação" sub="Quem já foi coordenador, auxiliar ou apoio da missão e dos setores, em todas as missões encerradas.">
        <a href={`/${slug}/relatorio-coordenacao/exportar${busca ? `?${busca}` : ""}`} className="qd-btn qd-btn-ghost text-sm">Exportar Excel</a>
      </Titulo>
      <form className="card p-4 mb-6 flex flex-wrap items-end gap-3 text-sm">
        {campo("tipo", "Tipo de missão", d.tipos.map((t) => [t.valor, t.rotulo]), "Todos")}
        {campo("setor", "Setor", d.setores.map((s) => [s.nome, s.nome]), "Todos")}
        {campo("funcao", "Função", FUNCOES.map((x) => [x, rotulo(x)]), "Coordenador, auxiliar e apoio")}
        <label className="min-w-[12rem] flex-1">Nome<input name="q" defaultValue={f.q} placeholder="Buscar por nome" className="input mt-1 block w-full" /></label>
        <button className="btn-primary px-4 py-2">Filtrar</button>
        {busca && <Link href={`/${slug}/relatorio-coordenacao`} className="btn-link">Limpar</Link>}
      </form>
      {tabela("Coordenação da missão", r.missao, false)}
      {tabela("Coordenação de setores", r.setores, true)}
    </div>
  );
}
