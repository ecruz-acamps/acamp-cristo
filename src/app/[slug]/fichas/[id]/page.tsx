import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao, salvar } from "../acoes";
import { acao as tribos } from "../../tribos/acoes";
import { Formulario } from "../formulario";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default async function Fichas({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ q?: string; ok?: string; erro?: string }>;
}) {
  const { slug, id } = await params;
  const { q = "", ok, erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.valor_campista, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e,
      separacoes: await tx`select id, ficha_a::text as a, ficha_b::text as b, servo_id::text from app.separacao where edicao_id = ${id}`,
      lideres: await tx`select s.id::text, p.nome from app.servo s join app.setor x on x.id = s.setor_id join app.pessoa p on p.id = s.pessoa_id
        where s.edicao_id = ${id} and s.status = 'ATIVO' and x.nome = 'LÍDERES' order by p.nome`,
      nucleos: await tx`select id, nome from app.nucleo order by nome`,
      fichas: await tx`select f.id::text, f.nome_completo as nome, f.telefone, f.dados->>'cpf' as cpf, p.numero, n.nome as nucleo, t.nome as tribo,
          p.camiseta, p.observacao, p.pagamento_forma as forma, p.pago from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id
        left join app.nucleo n on n.id = p.nucleo_id left join app.tribo t on t.id = p.tribo_id
        where p.edicao_id = ${id} order by p.numero nulls first, f.nome_completo`,
      desistencias: await tx`select numero, nome, nucleo, motivo, to_char(em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando from app.desistencia where edicao_id = ${id} order by em desc`,
    };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "prefichas.editar") && !d.e.encerrada_em;
  const lista = q ? d.fichas.filter((f) => norm(`${f.numero ?? ""} ${f.nome} ${f.telefone} ${f.cpf ?? ""} ${f.nucleo ?? ""} ${f.tribo ?? ""}`).includes(norm(q))) : d.fichas;
  const pagantes = d.fichas.filter((f) => f.pago && !["ISENTO", "PAGO OUTRA MISSAO"].includes(f.forma));
  const quitados = d.fichas.filter((f) => f.pago || ["ISENTO", "PAGO OUTRA MISSAO"].includes(f.forma));
  const porTamanho: Record<string, number> = {};
  for (const f of d.fichas) porTamanho[f.camiseta ?? "sem tamanho"] = (porTamanho[f.camiseta ?? "sem tamanho"] ?? 0) + 1;
  const camisetas = Object.entries(porTamanho).map(([c, n]) => `${c}: ${n}`).join(" · ");
  const base = `/${slug}/fichas/${id}`;
  const th = "text-left px-4 py-2", td = "px-4 py-2";

  return (
    <div data-tela>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="page-title">Fichas dos Núcleos (Neocampistas)</h1>
        <span className="flex gap-2">
          <Link href={`/${slug}/fichas-online/${id}`} className="qd-btn qd-btn-ghost text-sm">Fichas online</Link>
          {editar && <Link href={`${base}/nucleos`} className="qd-btn qd-btn-ghost text-sm">Controle por núcleo</Link>}
          {editar && <a href="#nova" className="btn-primary px-4 py-2 text-sm">+ Nova ficha</a>}
        </span>
      </div>

      {ok && <p role="status" className="mb-4 rounded-lg border border-green-600/40 bg-green-600/10 px-4 py-2 text-sm text-green-800">✓ Salvo.</p>}
      {erro && <p role="alert" className="card p-3 mb-4 text-sm text-[var(--signal)]">{erro === "trava" ? "Não foi possível criar o alerta. Ele pode já existir." : "Não foi possível aplicar. A desistência exige o motivo."}</p>}

      <form className="flex flex-wrap items-center gap-3 mb-4" role="search">
        <input name="q" type="search" defaultValue={q} placeholder="Buscar por nome, nº da ficha, CPF, telefone, núcleo ou tribo"
          aria-label="Buscar neocampista" className="input text-sm w-full sm:w-96" />
        <button className="btn-primary px-4 py-2 text-sm">Buscar</button>
        {q && (<>
          <Link href={base} className="btn-link text-sm">Limpar</Link>
          <span className="text-sm text-[var(--ink-soft)]/70">{lista.length} de {d.fichas.length} fichas</span>
        </>)}
      </form>

      <div className="card p-4 mb-4 text-sm">
        <p><strong>{d.fichas.length}</strong> neocampistas · {quitados.length} quitados, {d.fichas.length - quitados.length} pendentes · arrecadado <strong>{reais(pagantes.length * Number(d.e.valor_campista))}</strong></p>
        <p className="mt-1 text-xs text-[var(--ink-soft)]/70">Camisetas: {camisetas || "nenhuma"}</p>
        {editar && (
          <form action={acao.bind(null, slug, id)} className="mt-3 flex flex-wrap items-center gap-2">
            <input type="hidden" name="acao" value="valor" />
            <label className="text-xs text-[var(--ink-soft)]/80">Valor por campista (R$){" "}
              <input name="valor" inputMode="decimal" defaultValue={d.e.valor_campista} required className="input inline-block w-24" /></label>
            <button className="btn-link px-3 text-sm">Salvar valor</button>
          </form>
        )}
      </div>

      <div className="card overflow-hidden mb-8">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="qd-thead">
              <tr>{["Nº", "Núcleo", "Nome", "Telefone", "Situação", "Tribo", "Camiseta", ""].map((t, i) => <th key={i} className={th}>{t}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {lista.map((f) => {
                const fone = String(f.telefone ?? "").replace(/\D/g, "");
                const quitada = f.pago || ["ISENTO", "PAGO OUTRA MISSAO"].includes(f.forma);
                return (
                  <tr key={f.id}>
                    <td className={td}>{f.numero ?? "—"}</td>
                    <td className={td}>{f.nucleo ?? "—"}</td>
                    <td className={td}>
                      {f.nome}
                      {f.observacao && <span className="mt-0.5 block max-w-xs text-xs text-[var(--ink-soft)]" title="Observação">📝 {f.observacao}</span>}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {fone.length >= 10 ? <a href={`https://wa.me/55${fone}`} target="_blank" rel="noopener noreferrer" title="Enviar mensagem no WhatsApp" className="hover:underline">{f.telefone}</a> : f.telefone || "—"}
                    </td>
                    <td className={td}>{quitada ? (f.pago ? "OK - PAGO" : f.forma) : <span className="text-[var(--signal)]">pendente</span>}</td>
                    <td className={td}>{f.tribo ?? "—"}</td>
                    <td className={td}>{f.camiseta ?? "—"}</td>
                    <td className={`${td} text-right whitespace-nowrap`}><Link href={`${base}/${f.id}`} className="btn-link">Ver/Editar</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {d.fichas.length === 0 && <p className="p-4 text-[var(--ink-soft)]/60">Nenhuma ficha cadastrada.</p>}
        {d.fichas.length > 0 && lista.length === 0 && <p className="p-4 text-[var(--ink-soft)]/60">Nenhuma ficha encontrada para “{q}”.</p>}
      </div>

      {editar && (
        <div className="card p-4 mb-8" id="nova">
          <h2 className="font-bold mb-3">Cadastrar ficha de papel</h2>
          <Formulario nova salvar={salvar.bind(null, slug, id, null)} valores={{ uf: "SC" }} nucleos={d.nucleos as never} base={base} />
        </div>
      )}

      <div className="card p-4 mb-8" id="alertas">
        <h2 className="font-bold mb-3">Alertas de parentesco/amizade ({d.separacoes.length})</h2>
        {editar && (
          <form action={tribos.bind(null, slug, id)} className="flex flex-wrap items-end gap-3 text-sm mb-3">
            <input type="hidden" name="acao" value="separar" /><input type="hidden" name="volta" value="fichas" />
            <label className="flex-1 min-w-[16rem]">Ficha<select name="ficha" required className="input mt-1 w-full"><option value="">Selecione</option>
              {d.fichas.map((f) => <option key={f.id} value={f.id}>{f.numero ?? "—"} — {f.nome}</option>)}</select></label>
            <label className="flex-1 min-w-[16rem]">Não pode ficar na mesma tribo que<select name="alvo" required className="input mt-1 w-full"><option value="">Selecione</option>
              <optgroup label="Fichas (neocampistas)">{d.fichas.map((f) => <option key={f.id} value={`ficha:${f.id}`}>{f.numero ?? "—"} — {f.nome}</option>)}</optgroup>
              <optgroup label="Líderes">{d.lideres.map((l) => <option key={l.id} value={`lider:${l.id}`}>Líder: {l.nome}</option>)}</optgroup></select></label>
            <button className="btn-primary px-4 py-2 text-sm">Adicionar</button>
          </form>)}
        <ul className="space-y-1 text-sm">{d.separacoes.map((s) => {
          const nome = (x: string) => d.fichas.find((f) => f.id === x)?.nome ?? "?";
          return (<li key={s.id} className="flex flex-wrap items-center gap-2">{nome(s.a)} e {s.b ? nome(s.b) : `o(a) líder ${d.lideres.find((l) => l.id === s.servo_id)?.nome ?? "(sem acesso ao quadrante)"}`}
            {editar && <form action={tribos.bind(null, slug, id)}><input type="hidden" name="acao" value="desfazer" /><input type="hidden" name="volta" value="fichas" /><input type="hidden" name="id" value={s.id} /><button className="btn-danger-link text-xs">Remover</button></form>}</li>);
        })}</ul>
      </div>

      <div className="card overflow-hidden" id="desistencias">
        <div className="qd-card-head">Desistências ({d.desistencias.length})</div>
        {d.desistencias.length === 0 ? (
          <p className="p-4 text-sm text-[var(--ink-soft)]/60">Nenhuma desistência. Abra a ficha e use <strong>Desistiu</strong>: a ficha sai da lista e o motivo fica aqui.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="qd-thead"><tr>{["Nº", "Núcleo", "Nome", "Motivo", "Quando"].map((t) => <th key={t} className={th}>{t}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">
                {d.desistencias.map((x, i) => (
                  <tr key={i}><td className={td}>{x.numero ?? "—"}</td><td className={td}>{x.nucleo ?? "—"}</td><td className={td}>{x.nome}</td>
                    <td className={`${td} max-w-md`}>{x.motivo}</td><td className={`${td} whitespace-nowrap text-xs`}>{x.quando}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
