import { TabelaFiltravel } from "./filtro-tabela";
import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregarFila, filtrarFila, repetidas } from "@/lib/fila-lista.mjs";
import { pode } from "@/lib/permissoes.mjs";
import { STATUS } from "@/lib/prefichas.mjs";
import { Abas, TD, Titulo } from "../../ui";

const COR: Record<string, string> = {
  aguardando: "bg-amber-100 text-amber-900", em_contato: "bg-sky-100 text-sky-900", confirmado: "bg-green-100 text-green-800",
  participou: "bg-violet-100 text-violet-900", desistiu: "bg-red-100 text-red-800", retirado: "bg-gray-200 text-gray-700",
};

export default async function Fila({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const filtro = { q: String(sp.q ?? "").slice(0, 100), status: sp.status ?? "fila", modalidade: sp.modalidade ?? "",
    cidade: sp.cidade ?? "", bairro: sp.bairro ?? "", ordem: sp.ordem ?? "", preferencia: sp.preferencia ?? "" };
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    linhas: await carregarFila(tx),
    modalidades: await tx`select valor, rotulo from app.modalidade order by ordem, rotulo`,
  }));
  const lista = filtrarFila(d.linhas, filtro);
  const duplicadas = repetidas(d.linhas);
  const naFila = d.linhas.filter((l) => l.status === "aguardando" || l.status === "em_contato");
  const opcoes = (v: (string | null)[]) => [...new Set(v.filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const consulta = (extra: Record<string, string>) => new URLSearchParams(Object.entries({ ...filtro, ...extra }).filter(([, v]) => v)).toString();

  return (
    <div data-tela>
      <Titulo texto="Fila de espera" sub={`${naFila.length} pessoa(s) aguardando · ordem de entrada na fila`}>
        {pode(permissoes, "*") && <Link href={`/${slug}/importacao`} className="qd-btn qd-btn-ghost text-sm">Importar planilha</Link>}
        <Link href={`/${slug}/prefichas/resumo`} className="qd-btn qd-btn-ghost text-sm">Resumo por cidade</Link>
        <Link href={`/${slug}/prefichas/revisar`} className="qd-btn qd-btn-ghost text-sm">Revisar modalidade</Link>
        <a href={`/${slug}/prefichas/exportar?${consulta({})}`} className="qd-btn qd-btn-ghost text-sm">Exportar CSV</a>
        <Link href={`/${slug}/inscricao`} className="btn-primary px-4 py-2 text-sm">Formulário público</Link>
      </Titulo>

      <Abas atual={filtro.modalidade} itens={[{ valor: "", rotulo: "Todas" }, ...d.modalidades].map((m) => [m.valor,
        <>{m.rotulo} <span className="ml-1 rounded-full bg-[var(--sky)]/10 px-2 text-xs">{naFila.filter((l) => !m.valor || l.modalidade === m.valor).length}</span></>,
        `?${consulta({ modalidade: m.valor })}`])} />

      <form className="flex flex-wrap gap-2 mb-4 text-sm" role="search">
        <input type="hidden" name="modalidade" value={filtro.modalidade} />
        <input name="q" type="search" defaultValue={filtro.q} placeholder="Buscar por nome, e-mail, telefone ou bairro" aria-label="Buscar" className="input w-full sm:w-80" />
        <select name="status" defaultValue={filtro.status} aria-label="Status" className="input w-64">
          <option value="fila">Na fila (aguardando + em contato)</option><option value="todos">Todos os status</option>
          {Object.entries(STATUS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <select name="cidade" defaultValue={filtro.cidade} aria-label="Cidade" className="input w-48">
          <option value="">Todas as cidades</option>{opcoes(d.linhas.map((l) => l.cidade)).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select name="bairro" defaultValue={filtro.bairro} aria-label="Bairro" className="input w-48">
          <option value="">Todos os bairros</option>{opcoes(d.linhas.filter((l) => !filtro.cidade || l.cidade === filtro.cidade).map((l) => l.bairro)).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select name="ordem" defaultValue={filtro.ordem} aria-label="Ordenar" className="input w-48">
          <option value="">Ordem: posição na fila</option><option value="nome">Ordem: nome (A–Z)</option>
        </select>
        <label className="flex items-center gap-2"><input type="checkbox" name="preferencia" value="1" defaultChecked={!!filtro.preferencia} /> Só com preferência</label>
        <button className="btn-primary px-4 py-2">Filtrar</button>
      </form>

      <TabelaFiltravel key={consulta({})} colunas={["Posição", "Na fila desde", "Nome", "Idade", "Modalidade", "Cidade", "Telefone", "Status"]} linhas={lista.map((l) => {
          const fone = String(l.telefone).replace(/\D/g, "");
          const situacao = (STATUS as Record<string, string>)[l.status];
          const quando = String(l.desde).replace(/^(\d\d)\/(\d\d)\/(\d{4})/, "$3$2$1");
          return { id: String(l.id),
            textos: [String(l.posicao ?? ""), String(l.desde).slice(0, 10), l.nome, String(l.idade ?? ""), l.rotulo, `${l.cidade}/${l.uf}`, l.telefone, situacao],
            valores: [l.posicao, quando, l.nome, l.idade, l.rotulo, `${l.cidade}/${l.uf}`, l.telefone, situacao],
            no: (
            <tr>
              <td className={`${TD} font-mono font-semibold`}>{l.posicao ?? "—"}</td>
              <td className={`${TD} whitespace-nowrap text-xs`}>{l.desde}</td>
              <td className={TD}>
                <Link href={`/${slug}/prefichas/${l.id}`} className="font-medium hover:underline">{l.nome}</Link>
                {l.preferencia && <span className="ml-2 rounded-full bg-[#faf3e0] px-2 py-0.5 text-[0.65rem] font-semibold text-[#8a6616]" title={l.preferencia}>★ preferência</span>}
                {duplicadas.has(l.id) && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[0.65rem] font-semibold text-red-800" title="Mesmo e-mail ou telefone de outra ficha">possível duplicado</span>}
                {l.recusas > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[0.65rem] font-semibold text-amber-900">{l.recusas} recusa(s)</span>}
              </td>
              <td className={TD}>{l.idade}</td>
              <td className={TD}>{l.rotulo}</td>
              <td className={TD}>{l.cidade}/{l.uf}{l.bairro && <span className="block text-xs text-[var(--ink-soft)]/70">{l.bairro}</span>}</td>
              <td className={`${TD} whitespace-nowrap`}>{fone.length >= 10 ? <a href={`https://wa.me/55${fone}`} target="_blank" rel="noopener noreferrer" className="hover:underline">{l.telefone}</a> : l.telefone}</td>
              <td className={TD}><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${COR[l.status]}`}>{situacao}</span></td>
            </tr>
          ) };
        })} />
      {!lista.length && <p className="text-sm text-[var(--ink-soft)]/60">Nenhuma pré-ficha encontrada com esses filtros.</p>}
    </div>
  );
}
