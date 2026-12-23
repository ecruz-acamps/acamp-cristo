import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { Titulo } from "../../ui";

const COR_SERVOS = "#3155A6", COR_CAMPISTAS = "#A67C22";

export default async function Estatisticas({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    edicoes: await tx`select e.id, e.numero || 'º ' || m.rotulo as nome,
        (select count(*)::int from app.servo s where s.edicao_id = e.id and s.status = 'ATIVO') as servos,
        (select count(*)::int from app.participacao p where p.edicao_id = e.id) as campistas
      from app.edicao e join app.modalidade m on m.valor = e.modalidade order by e.data_inicio nulls first, m.ordem, e.numero`,
    t: (await tx`select (select count(*)::int from app.pessoa) as pessoas, (select count(*)::int from app.servo where status = 'ATIVO') as participacoes,
      (select count(*)::int from (select 1 from app.servo where status = 'ATIVO' group by pessoa_id having count(*) >= 2) x) as veteranos`)[0],
  }));
  const lista = d.edicoes.filter((e) => e.servos || e.campistas);
  const max = Math.max(1, ...lista.flatMap((e) => [e.servos, e.campistas]));
  const caixa = (v: number, r: string) => <div className="kpi-card"><div className="text-2xl font-bold font-mono text-[var(--ink)]">{v}</div><div className="text-xs text-[var(--ink-soft)]/70">{r}</div></div>;
  const barra = (v: number, cor: string, rotulo: string) => (
    <div className="flex items-center gap-2" title={`${v} ${rotulo}`}>
      <div className="h-2.5 rounded-sm" style={{ width: `${(v / max) * 85}%`, minWidth: v ? 2 : 0, background: cor }} />
      <span className="text-[0.65rem] font-mono text-[var(--ink-soft)]">{v}</span>
    </div>
  );
  return (
    <div data-tela>
      <Titulo texto="Estatísticas" sub="Servos e campistas por edição, em todas as missões registradas." />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {caixa(lista.length, "Missões")}{caixa(d.t.pessoas, "Pessoas cadastradas")}{caixa(d.t.participacoes, "Participações de servos")}{caixa(d.t.veteranos, "Serviram 2+ missões")}
      </div>
      <div className="card p-4">
        <div className="flex items-center gap-5 mb-3 text-xs text-[var(--ink-soft)]">
          <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: COR_SERVOS }} />Servos</span>
          <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: COR_CAMPISTAS }} />Campistas</span>
        </div>
        <div className="space-y-3">
          {lista.map((e) => (
            <div key={e.id} className="grid grid-cols-[8rem_1fr] items-center gap-2">
              <span className="text-xs text-right text-[var(--ink-soft)]">{e.nome}</span>
              <div className="space-y-0.5">{barra(e.servos, COR_SERVOS, "servos")}{barra(e.campistas, COR_CAMPISTAS, "campistas")}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
