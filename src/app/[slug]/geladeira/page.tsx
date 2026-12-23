import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { Tabela, TD, Titulo } from "../../ui";

export default async function Geladeira({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const registros = await noContexto(contaId, acampamento.id, (tx) => tx`select g.id, g.pessoa_id, p.nome, g.motivo, g.solicitado_por,
      to_char(g.ate, 'DD/MM/YYYY') as ate, to_char(g.criada_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as colocada,
      to_char(g.retirada_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as retirada, g.retirada_em is null and g.ate >= app.hoje() as ativa
    from app.geladeira g join app.pessoa p on p.id = g.pessoa_id order by g.ate, p.nome limit 300`);
  const ativas = registros.filter((g) => g.ativa), fora = registros.filter((g) => !g.ativa);
  const ficha = (g: (typeof registros)[number]) => <Link href={`/${slug}/pessoas/${g.pessoa_id}`} className="font-medium text-[var(--ink)] hover:underline">{g.nome}</Link>;
  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto="🧊 Geladeira" sub="Servos que ficam um tempo sem poder servir. Para colocar ou tirar alguém, abra a ficha da pessoa." />
      <Tabela titulo={`Na geladeira agora (${ativas.length})`} colunas={["Nome", "Até", "Motivo", "Solicitado por", "Colocada em"]}>
        {ativas.map((g) => <tr key={g.id}><td className={TD}>{ficha(g)}</td><td className={`${TD} whitespace-nowrap`}>{g.ate}</td><td className={`${TD} max-w-md`}>{g.motivo}</td><td className={TD}>{g.solicitado_por}</td><td className={`${TD} text-xs`}>{g.colocada}</td></tr>)}
        {!ativas.length && <tr><td colSpan={5} className={`${TD} text-[var(--ink-soft)]/60`}>Ninguém na geladeira.</td></tr>}
      </Tabela>
      {fora.length > 0 && (
        <details className="card p-4 text-sm">
          <summary className="cursor-pointer font-medium text-[var(--ink)]">Já saíram ({fora.length})</summary>
          <ul className="mt-3 space-y-1 text-[var(--ink-soft)]">
            {fora.map((g) => <li key={g.id}>{ficha(g)} · até {g.ate} · {g.motivo} · solicitado por {g.solicitado_por} · {g.retirada ? `retirada em ${g.retirada}` : "terminou no prazo"}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
