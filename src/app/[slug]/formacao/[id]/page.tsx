import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { FORMAS, valorServo, resumo } from "@/lib/pagamentos.mjs";
import { salvarValores } from "../acoes";
import { Icon } from "../../../icones";
import { Escolha, Presenca, SetorCard, Valor } from "../../servos/[id]/controles";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default async function Formacao({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string; q?: string; setor?: string }>;
}) {
  const { slug, id } = await params;
  const { erro, q = "", setor: filtro = "" } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.valor_interna, e.valor_externa, m.rotulo
      from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, setores: await tx`select nome from app.setor order by nome`, servos: await tx`select s.id, s.funcao, s.formacao1, s.formacao2, s.formacao3, s.motivo_falta1, s.motivo_falta2,
        s.motivo_falta3, p.nome, p.camiseta, t.nome as setor, g.forma, g.valor, g.pago,
        (select count(*)::int from app.servo x where x.pessoa_id = p.id) as missoes
      from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      left join app.servo_pagamento g on g.servo_id = s.id
      where s.edicao_id = ${id} and s.status = 'ATIVO' order by t.ordem, p.nome` };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const r = resumo(d.servos as never, d.e as never);
  const chave = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const filtrando = !!(q || filtro);
  const lista = d.servos.filter((s) => (!filtro || s.setor === filtro) && (!q || chave(s.nome).includes(chave(q))));
  const vazio: [string, string] = ["", "—"];
  return (<div data-tela className="mx-auto w-full max-w-6xl">
    <div className="mb-6">
      <a href={`/${slug}/formacao/${id}/exportar`} className="qd-btn qd-btn-ghost float-right text-sm">Exportar faltas (Excel)</a><h1 className="page-title">Formação</h1>
      <p className="page-sub">{d.e.numero}º {d.e.rotulo}{d.e.encerrada_em && " (encerrada)"}</p>
    </div>
    <div className="qd-surface mb-6 p-3 sm:p-4">
      <form className="flex flex-wrap gap-2.5">
        <div className="relative w-full sm:min-w-64 sm:max-w-sm sm:flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9aa1b5]"><Icon name="search" className="h-4 w-4" /></span>
          <input name="q" defaultValue={q} placeholder="Buscar por nome do servo..." className="qd-field !pl-9" />
        </div>
        <select name="setor" defaultValue={filtro} className="qd-field sm:!w-auto sm:min-w-52">
          <option value="">Todos os setores</option>
          {d.setores.map((x) => <option key={x.nome}>{x.nome}</option>)}
        </select>
        <button className="qd-btn cursor-pointer bg-ink px-5 py-2.5 text-white">Buscar</button>
        {filtrando && <Link href={`/${slug}/formacao/${id}`} className="btn-link self-center text-sm">Limpar</Link>}
      </form>
    </div>
    {erro && <p className="mb-4 rounded-xl bg-[#f7e6e3] px-4 py-3 text-sm text-signal">Não foi possível salvar. Confira os valores e se a missão está aberta.</p>}
    <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <p className="text-ink">Esperado <strong>{reais(r.esperado)}</strong> · arrecadado <strong>{reais(r.arrecadado)}</strong> · pendente <strong>{reais(r.esperado - r.arrecadado)}</strong> · {r.pagaram} quitados, {r.devem} devendo</p>
      {editar && (
        <form action={salvarValores.bind(null, slug, id)} className="flex flex-wrap items-center gap-2 text-xs text-[#697089]">
          <label className="flex items-center gap-1">Equipe interna <input name="interna" inputMode="decimal" defaultValue={d.e.valor_interna} required className="input !w-20 !py-1" /></label>
          <label className="flex items-center gap-1">Externa <input name="externa" inputMode="decimal" defaultValue={d.e.valor_externa} required className="input !w-20 !py-1" /></label>
          <button className="qd-btn qd-btn-ghost cursor-pointer">Salvar valores</button>
        </form>
      )}
    </div>
    {filtrando && !lista.length && <p className="text-ink-soft/60">Nenhum servo encontrado.</p>}
    {d.setores.map((x) => x.nome as string).map((setor) => {
      const doSetor = lista.filter((s) => s.setor === setor);
      if (filtrando && !doSetor.length) return null;
      return (<SetorCard key={`${setor}-${filtrando}`} titulo={setor} quantidade={doSetor.length} acao={null} iniciarAberto={filtrando}>
        {!doSetor.length ? <p className="px-4 py-4 text-sm text-ink-soft/60">Nenhum servo neste setor ainda.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="qd-thead"><tr>{["Nome", "1ª Formação", "2ª Formação", "3ª Formação", "Camiseta", "Pago", "Forma", "Valor"].map((c) => <th key={c} className="px-4 py-2 text-left">{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {doSetor.map((s) => {
                  const onde = { slug, edicao: id, servo: s.id as string };
                  return (<tr key={s.id} data-nome={s.nome}>
                    <td className="px-4 py-2">{s.nome}{s.missoes <= 1 && <span className="ml-2 whitespace-nowrap rounded-full bg-[#e6f2ea] px-2 py-0.5 font-mono text-[0.65rem] font-medium text-[#2f6b45]">1 servir</span>}</td>
                    {([1, 2, 3] as const).map((n) => <td key={n} className="px-4 py-2"><Presenca onde={onde} numero={n} valor={s[`formacao${n}`]} motivo={s[`motivo_falta${n}`]} desativado={!editar} /></td>)}
                    <td className="min-w-24 px-4 py-2"><Escolha onde={onde} campo="camiseta" valorInicial={s.camiseta ?? ""} desativado={!editar} opcoes={[vazio, ...["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"].map((c): [string, string] => [c, c])]} /></td>
                    <td className="min-w-20 px-4 py-2"><Escolha onde={onde} campo="pago" valorInicial={s.pago ? "sim" : "nao"} desativado={!editar} opcoes={[["sim", "Sim"], ["nao", "Não"]]} /></td>
                    <td className="min-w-32 px-4 py-2"><Escolha onde={onde} campo="forma" valorInicial={s.forma ?? ""} desativado={!editar} opcoes={[vazio, ...FORMAS.map((f): [string, string] => [f, f])]} /></td>
                    <td className="px-4 py-2"><Valor onde={onde} valor={s.valor ?? ""} regra={String(valorServo({ ...s, valor: null } as never, d.e as never))} desativado={!editar} /></td>
                  </tr>);
                })}
              </tbody>
            </table>
          </div>
        )}
      </SetorCard>);
    })}
  </div>);
}
