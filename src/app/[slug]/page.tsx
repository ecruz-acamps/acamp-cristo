import Link from "next/link";
import { cookies } from "next/headers";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { itensDoMenu } from "@/lib/menu.mjs";
import { pode } from "@/lib/permissoes.mjs";
import { Icon } from "../icones";

export default async function Painel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug);
  const itens = itensDoMenu(permissoes);
  const edicoes = !(pode(permissoes, "quadrante.ver") || pode(permissoes, "quadrante.editar")) ? [] : await noContexto(contaId, acampamento.id, (tx) => tx`
    select e.id, e.numero || 'º ' || m.rotulo as nome,
      count(s.id) filter (where s.status = 'ATIVO')::int as ativos,
      count(s.id) filter (where s.status = 'ATIVO' and s.confirmado)::int as sim,
      count(s.id) filter (where s.status = 'RECUSOU')::int as nao,
      count(s.id) filter (where s.status = 'DESISTIU')::int as desistiu,
      count(s.id) filter (where s.status = 'ATIVO' and s.cerco_hora is not null)::int as cerco,
      count(s.id) filter (where s.status = 'ATIVO' and g.pago)::int as pagos,
      (select count(*)::int from app.participacao p where p.edicao_id = e.id) as campistas
    from app.edicao e join app.modalidade m on m.valor = e.modalidade
      left join app.servo s on s.edicao_id = e.id left join app.servo_pagamento g on g.servo_id = s.id
    group by e.id, m.rotulo, m.ordem order by (e.encerrada_em is not null), e.ordem nulls first, m.ordem, e.numero desc`);
  // atalho do controle por núcleo: missões abertas, com o que já chegou e o que falta
  const nucleos = !pode(permissoes, "prefichas.editar") ? [] : await noContexto(contaId, acampamento.id, (tx) => tx`
    select e.id, e.numero || 'º ' || m.rotulo as nome,
      (select count(*)::int from app.participacao p where p.edicao_id = e.id)
        + (select count(*)::int from app.ficha_online f where f.edicao_id = e.id and f.status in ('ENVIADA','DEVOLVIDA')) as recebidas,
      (select count(*)::int from app.ficha_online f where f.edicao_id = e.id and f.status in ('ENVIADA','DEVOLVIDA')) as conferir
    from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.encerrada_em is null order by e.ordem nulls first, m.ordem, e.numero desc`);
  const atalho = nucleos.length > 0 && (
    <div className="card mt-6 px-4 py-3">
      <h2 className="text-sm font-medium text-ink mb-1">Controle por núcleo</h2>
      {nucleos.map((n) => <p key={n.id} className="text-sm"><Link className="btn-link" href={`/${slug}/fichas/${n.id}/nucleos`}>{n.nome}</Link> <span className="text-ink-soft">{n.recebidas} {n.recebidas === 1 ? "ficha recebida" : "fichas recebidas"}{n.conferir ? `, ${n.conferir} a conferir` : ""}</span></p>)}
    </div>
  );
  const escolhida = (await cookies()).get("edicao")?.value;
  const e = edicoes.find((x) => x.id === escolhida) ?? edicoes[0];
  const horas = !e ? [] : await noContexto(contaId, acampamento.id, (tx) => tx`select cerco_hora as h, count(*)::int as n from app.servo
    where edicao_id = ${e.id} and status = 'ATIVO' and cerco_hora is not null group by 1`);
  const porHora = Array.from({ length: 24 }, (_, h) => ({ h, n: (horas.find((x) => x.h === h)?.n ?? 0) as number }));
  const vagos = porHora.filter((x) => !x.n).length, criticos = porHora.filter((x) => x.n <= 2);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const dois = (n: number) => String(n % 24).padStart(2, "0");
  if (!e) return (<>
    <h1>{acampamento.nome}</h1>
    {atalho}
    <ul className="blocos">{itens.map(([rota, texto]) => <li key={rota}><Link href={`/${slug}/${rota}`}>{texto}</Link></li>)}</ul>
    {!itens.length && <p>Seu login ainda não tem nenhum módulo liberado. Fale com o administrador.</p>}
  </>);
  const kpis: [string, string | number, string, string, string, string, number?][] = [
    ["Servos que disseram sim", e.sim, "servos", "users", "var(--ink)", "color-mix(in srgb, var(--ink) 10%, var(--card))"],
    ["Disseram não", e.nao, "servos", "alert", "var(--signal)", "var(--signal-soft)"],
    ["Desistiram", e.desistiu, "servos", "alert", "var(--signal)", "var(--signal-soft)"],
    ["Neocampistas inscritos", e.campistas, "relatorios", "clipboard", "var(--sky)", "var(--sky-soft)"],
    ["Escalados no Cerco", `${e.cerco}/${e.ativos}`, "escala", "clock", "var(--purple)", "var(--purple-soft)", pct(e.cerco, e.ativos)],
    ["Horários vagos no Cerco", vagos, "escala", "alert", "var(--signal)", "var(--signal-soft)"],
    ["Servos que pagaram", `${e.pagos}/${e.ativos}`, "formacao", "coin", "var(--success)", "var(--success-soft)", pct(e.pagos, e.ativos)],
  ];
  return (<div data-tela>
    <h1 className="page-title mb-6">{e.nome}</h1>
    <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7 gap-3 sm:gap-4">
      {kpis.map(([rotulo, valor, rota, icone, cor, fundo, p]) => (
        <Link key={rotulo} href={`/${slug}/${rota}${rota === "relatorios" ? "" : "/" + e.id}`} className="kpi-card hover:-translate-y-0.5 hover:shadow-lg transition-all flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="kpi-icon" style={{ background: fundo, color: cor }}><Icon name={icone} className="w-5 h-5" /></div>
            {p !== undefined && <span className="text-xs font-semibold" style={{ color: cor }}>{p}%</span>}
          </div>
          <div><div className="kpi-value">{valor}</div><div className="kpi-label">{rotulo}</div></div>
          {p !== undefined && <div className="kpi-bar-track"><div className="kpi-bar-fill" style={{ width: `${Math.min(p, 100)}%`, background: cor }} /></div>}
        </Link>
      ))}
    </div>
    {criticos.length > 0 && (
      <div className="card mt-6 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Icon name="clock" className="w-4 h-4 shrink-0 text-amber" />
          <span className="text-sm font-medium text-ink"><strong className="text-amber">{criticos.length}</strong> {criticos.length === 1 ? "horário" : "horários"} com 2 ou menos pessoas no Cerco</span>
          <Link className="btn-link text-xs ml-auto" href={`/${slug}/escala/${e.id}`}>Cerco de Jericó →</Link>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {criticos.map((c) => <span key={c.h} className="text-xs rounded-full px-2 py-0.5 border border-amber/25 bg-[#f7ece0] text-ink-soft">{dois(c.h)}:00–{dois(c.h + 1)}:00 · <strong className="text-amber">{c.n}</strong></span>)}
        </div>
      </div>
    )}
    {atalho}
  </div>);
}
