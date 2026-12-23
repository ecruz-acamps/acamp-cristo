import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { CAMPOS, STATUS } from "@/lib/prefichas.mjs";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { acao } from "./acoes";
import { LinkAcesso } from "./link-acesso";
import { Conjuge, carregarCasal } from "./conjuge";
import { Aviso, Tabela, TD, Titulo } from "../../../ui";

export default async function Ficha({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, id } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) notFound();
  const { f, historico, casal } = await noContexto(contaId, acampamento.id, async (tx) => ({
    casal: await carregarCasal(tx, id),
    f: (await tx`select f.*, f.data_nascimento::text as nascimento,
      (select posicao from app.posicoes() x where x.id = f.id) as posicao from app.pre_ficha f where id = ${id}`)[0],
    historico: await tx`select id, em, tipo, texto, autor from app.pre_ficha_historico where pre_ficha_id = ${id} order by em desc`,
  }));
  if (!f) notFound();
  const tudo: Record<string, string> = { ...f.dados, ...f, data_nascimento: f.nascimento };
  const texto = (v: string) => (v === "sim" ? "Sim" : v === "nao" ? "Não" : v);
  const th = "text-left align-top px-4 py-2 w-56 font-medium text-[var(--ink-soft)]/70";
  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto={f.nome_completo} sub={`${(STATUS as Record<string, string>)[f.status]}${f.posicao ? ` · posição ${f.posicao}` : ""}`}>
        <Link href={`/${slug}/prefichas`} className="qd-btn qd-btn-ghost text-sm">← Fila</Link>
      </Titulo>
      {erro && <Aviso erro>{erro === "casal" ? "Não foi possível aplicar. Atualize a página e confira os dados." : "Não aplicado. Recusa e fim da fila exigem comentário e a pessoa na fila."}</Aviso>}
      {podeAgirNaFila(permissoes) && (
        <div className="card p-4 mb-6">
          <form className="flex flex-wrap gap-2 text-sm" action={acao.bind(null, slug, id)}>
            <select name="acao" aria-label="O que fazer" className="input w-56"><option value="observacao">Anotar observação</option><option value="status">Mudar status</option>
              <option value="recusa">Registrar recusa do chamado</option><option value="fim_da_fila">Mover para o fim da fila</option></select>
            <select name="status" aria-label="Status" defaultValue={f.status} className="input w-44">{Object.entries(STATUS).filter(([v]) => v !== "retirado" || f.status === v).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
            <input name="texto" placeholder="Comentário ou motivo" maxLength={1000} className="input flex-1 min-w-48" />
            <button className="btn-primary px-4 py-2">Aplicar</button>
          </form>
          <LinkAcesso slug={slug} id={id} />
        </div>
      )}
      <Tabela titulo="Dados">
        {CAMPOS.filter(([c]) => tudo[c as string]).map(([c, r]) => <tr key={c as string}><th className={th}>{r as string}</th><td className={TD}>{texto(tudo[c as string])}</td></tr>)}
        </Tabela>
      <Conjuge slug={slug} id={id} dados={casal} editar={podeAgirNaFila(permissoes)} />
      <Tabela titulo="Histórico" colunas={["Quando", "O quê", "Detalhe"]}>
        {historico.map((h) => <tr key={h.id}><td className={`${TD} whitespace-nowrap text-xs`}>{h.em.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td>
          <td className={TD}>{h.tipo.replaceAll("_", " ")}</td><td className={TD}>{h.texto}{h.autor ? ` (${h.autor})` : ""}</td></tr>)}
      </Tabela>
    </div>
  );
}
