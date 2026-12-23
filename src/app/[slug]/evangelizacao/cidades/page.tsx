import { Tabela, TD, Titulo } from "../../../ui";
import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acaoCidade } from "../acoes";

export default async function Cidades({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string }> }) {
  const { slug } = await params;
  const { c } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  const cidades = await noContexto(contaId, acampamento.id, (tx) => tx`select id, nome, apelidos, vizinhas from app.cidade order by nome`);
  const editar = pode(permissoes, "quadrante.editar");
  const atual = cidades.find((x) => x.id === c);
  const nome = new Map(cidades.map((x) => [x.id, x.nome]));
  const enviar = acaoCidade.bind(null, slug);
  return (
    <div data-tela className="max-w-3xl">
      <Link href={`/${slug}/evangelizacao`} className="btn-link text-sm">← Evangelização</Link>
      <Titulo texto="Cidades vizinhas" sub="Uma equipe não visita casas da cidade de quem está nela; cidades vizinhas têm preferência." />
      {editar && (
        <div className="card p-4 mb-4 flex flex-wrap items-center gap-3">
          <form action={enviar} className="flex gap-2"><input type="hidden" name="acao" value="nova" /><input name="nome" required maxLength={80} placeholder="Outra cidade" className="input text-sm" /><button className="btn-primary px-4 py-2 text-sm">Adicionar</button></form>
          <form action={enviar} className="flex items-center gap-2"><input type="hidden" name="acao" value="carregar" /><button className="qd-btn-ghost text-sm">Carregar cidades de Santa Catarina</button><span className="text-xs text-[var(--ink-soft)]/60">vizinhança pronta só para a Grande Florianópolis</span></form>
        </div>)}
      {atual && editar && (
        <form className="card p-4 mb-4 space-y-3" action={enviar}><input type="hidden" name="acao" value="salvar" /><input type="hidden" name="id" value={atual.id} />
          <h2 className="font-semibold text-[var(--ink)]">{atual.nome}</h2>
          <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Outras formas de escrever (uma por linha)<textarea name="apelidos" rows={4} defaultValue={atual.apelidos.join("\n")} className="input text-sm w-full" /></label>
          <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Cidades vizinhas (Ctrl ou toque para marcar várias)<select name="vizinhas" multiple size={12} defaultValue={atual.vizinhas} className="input text-sm w-full">
            {cidades.filter((x) => x.id !== atual.id).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
          <button className="btn-primary px-4 py-2 text-sm">Salvar</button></form>)}
      <Tabela colunas={["Cidade", "Vizinhas"]}>
        {cidades.map((x) => <tr key={x.id}><td className={TD}>{editar ? <Link href={`/${slug}/evangelizacao/cidades?c=${x.id}`} className="btn-link">{x.nome}</Link> : x.nome}</td>
          <td className={`${TD} text-xs`}>{x.vizinhas.map((v: string) => nome.get(v)).join(", ") || "—"}</td></tr>)}
      </Tabela>
    </div>
  );
}
