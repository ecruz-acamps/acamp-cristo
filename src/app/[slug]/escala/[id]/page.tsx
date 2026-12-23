import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { HORAS, faixa } from "@/lib/cerco.mjs";
import { acao } from "../acoes";
import { Icon } from "../../../icones";

export default async function Escala({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, id } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.cerco_aberto, e.cerco_max, e.cerco_codigo, m.rotulo
      from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, servos: await tx`select s.id, s.cerco_hora, p.nome, t.nome as setor from app.servo s
      join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${id} and s.status = 'ATIVO' order by p.nome` };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const enviar = acao.bind(null, slug, id);
  const sem = d.servos.filter((s) => s.cerco_hora === null);
  const cobertos = HORAS.filter((h) => d.servos.some((s) => s.cerco_hora === h)).length;
  const porSetor = new Map<string, number>();
  for (const s of d.servos) if (s.cerco_hora !== null) porSetor.set(s.setor, (porSetor.get(s.setor) ?? 0) + 1);
  const kpis: [string, string | number, string, string, string, number?][] = [
    ["Inscritos no Cerco", d.servos.length - sem.length, "clipboard", "var(--ink)", "color-mix(in srgb, var(--ink) 10%, var(--card))"],
    ["Servos sem horário", sem.length, "alert", "var(--signal)", "var(--signal-soft)"],
    ["Horários vazios (24h)", 24 - cobertos, "alert", "var(--amber)", "var(--amber-soft)"],
    ["Horários cobertos", `${cobertos}/24`, "check", "var(--success)", "var(--success-soft)", Math.round((cobertos / 24) * 100)],
  ];
  return (<div data-tela>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="page-title">Dashboard — Cerco de Jericó</h1><p className="page-sub">{d.e.numero}º {d.e.rotulo}</p></div>
      <a href={`/${slug}/escala/${id}/exportar`} className="btn-link text-sm">Exportar grade 24h (Excel)</a>
      {d.e.cerco_codigo && <Link id="link-cerco" href={`/${slug}/cerco/${d.e.cerco_codigo}`} target="_blank" className="btn-link text-sm">Abrir link público</Link>}
    </div>
    {erro && <p className="mb-4 rounded-xl bg-[#f7e6e3] px-4 py-3 text-sm text-signal">Não foi possível aplicar.</p>}
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map(([rotulo, valor, icone, cor, fundo, pct]) => (
        <div key={rotulo} className="kpi-card flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="kpi-icon" style={{ background: fundo, color: cor }}><Icon name={icone} className="h-5 w-5" /></div>
            {pct !== undefined && <span className="text-xs font-semibold" style={{ color: cor }}>{pct}%</span>}
          </div>
          <div><div className="kpi-value">{valor}</div><div className="kpi-label">{rotulo}</div></div>
          {pct !== undefined && <div className="kpi-bar-track"><div className="kpi-bar-fill" style={{ width: `${pct}%`, background: cor }} /></div>}
        </div>
      ))}
    </div>
    {editar && (
      <div className="card mb-6 space-y-3 p-4 text-sm">
        <form action={enviar} className="flex flex-wrap items-center gap-3"><input type="hidden" name="acao" value="config" />
          <label className="flex items-center gap-2"><input type="checkbox" name="aberto" defaultChecked={d.e.cerco_aberto} /> Inscrições abertas</label>
          <label className="flex items-center gap-2">Vagas por hora <input name="max" type="number" min={1} max={500} required defaultValue={d.e.cerco_max} className="input !w-24" /></label>
          <button className="qd-btn qd-btn-cta cursor-pointer">Salvar</button></form>
        {d.e.cerco_codigo && (<form action={enviar} className="flex flex-wrap items-center gap-3"><input type="hidden" name="acao" value="novolink" />
          <code className="break-all text-xs text-[#697089]">/{slug}/cerco/{d.e.cerco_codigo}</code><button className="qd-btn qd-btn-ghost cursor-pointer">Trocar o link</button></form>)}
        {d.servos.length > 0 && (<form action={enviar} className="flex flex-wrap items-center gap-2"><input type="hidden" name="acao" value="hora" />
          <select name="servo" aria-label="Servo" className="input !w-64">{d.servos.map((s) => <option key={s.id} value={s.id}>{s.nome}{s.cerco_hora !== null ? ` (${faixa(s.cerco_hora)})` : ""}</option>)}</select>
          <select name="hora" aria-label="Horário" className="input !w-44"><option value="">Sem horário</option>{HORAS.map((h) => <option key={h} value={h}>{faixa(h)}</option>)}</select>
          <button className="qd-btn qd-btn-ghost cursor-pointer">Definir horário</button></form>)}
      </div>
    )}
    <div className="card mb-6 overflow-hidden">
      <div className="qd-card-head">Servos por Setor no Cerco</div>
      <table className="w-full text-sm"><tbody className="divide-y divide-line">
        {[...porSetor].sort((a, b) => b[1] - a[1]).map(([setor, n]) => <tr key={setor}><td className="px-4 py-2">{setor}</td><td className="px-4 py-2">{n}</td></tr>)}
      </tbody></table>
    </div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-display text-lg text-ink">Grade 24 horas</h2>
      <div className="flex items-center gap-4 text-xs text-ink-soft/60">
        {[["var(--success)", "completo (≥ 2)"], ["var(--signal)", "incompleto"], ["var(--line)", "vazio"]].map(([cor, t]) => (
          <span key={t} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: cor }} /> {t}</span>))}
      </div>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {HORAS.map((h) => {
        const nomes = d.servos.filter((s) => s.cerco_hora === h);
        const tom = !nomes.length ? null : nomes.length >= 2 ? "var(--success)" : "var(--signal)";
        return (
          <div key={h} className="horario-card flex flex-col gap-2" style={{ background: !tom ? "var(--card)" : nomes.length >= 2 ? "var(--success-soft)" : "var(--signal-soft)", borderColor: tom ? `color-mix(in srgb, ${tom} 35%, transparent)` : "var(--line)" }}>
            <div className="flex items-center justify-between"><span className="text-xs font-semibold text-ink-soft/70">{faixa(h)}</span><span className="h-2 w-2 rounded-full" style={{ background: tom ?? "var(--line)" }} /></div>
            <div className="font-mono text-xl font-bold" style={{ color: tom ?? "var(--ink-soft)" }}>{nomes.length}</div>
            <div className="line-clamp-2 min-h-[2.1em] text-[0.7rem] leading-snug text-ink-soft/60" title={nomes.map((s) => `${s.nome} (${s.setor})`).join(", ")}>{nomes.map((s) => s.nome).join(", ") || "Ninguém escalado"}</div>
          </div>
        );
      })}
    </div>
    {sem.length > 0 && (<div className="card mt-6 px-4 py-3"><p className="text-sm font-medium text-ink">Sem horário ({sem.length})</p><p className="mt-1 text-sm text-ink-soft/70">{sem.map((s) => s.nome).join(", ")}</p></div>)}
  </div>);
}
