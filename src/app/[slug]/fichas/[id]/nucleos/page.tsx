import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { TD, Tabela, Titulo } from "../../../../ui";

export default async function ControleNucleos({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, linhas: await tx`select n.nome, c.cadastradas, o.livres, o.conferir from app.nucleo n
      cross join lateral (select count(*)::int as cadastradas from app.participacao p where p.edicao_id = ${id} and p.nucleo_id = n.id) c
      cross join lateral (select count(*) filter (where f.status <> 'APROVADA')::int as livres,
          count(*) filter (where f.status in ('ENVIADA','DEVOLVIDA'))::int as conferir from app.ficha_online f where f.edicao_id = ${id} and f.nucleo_id = n.id) o
      order by n.nome`,
      sem: (await tx`select count(*)::int as n from app.participacao where edicao_id = ${id} and nucleo_id is null`)[0].n as number };
  });
  if (!d) notFound();
  const soma = (k: "cadastradas" | "livres" | "conferir") => d.linhas.reduce((n, l) => n + l[k], 0);
  const linha = (nome: string, cad: number, livres: number, conf: number, total = false) => (
    <tr key={nome} className={total ? "bg-[var(--paper)] font-bold" : ""}>
      <td className={TD}>{nome}</td><td className={TD}>{cad + livres}</td><td className={TD}>{conf}</td><td className={TD}>{cad}</td>
      <td className={TD}>{cad + livres === 0 ? "—" : livres === 0 ? "completo" : livres}</td></tr>);
  return (
    <div data-tela className="max-w-4xl">
      <Link href={`/${slug}/fichas/${id}`} className="btn-link text-sm">← Fichas</Link>
      <Titulo texto="Controle de fichas por núcleo" sub={`${d.e.nome}. Recebeu = fichas já cadastradas mais os cartões do núcleo ainda não usados. A conferir = preenchidas online e não aprovadas.`} />
      {d.sem > 0 && <p className="card p-3 mb-4 text-sm">{d.sem} ficha(s) cadastrada(s) sem núcleo não entram na conta.</p>}
      <Tabela colunas={["Núcleo", "Recebeu", "A conferir", "Cadastradas", "Faltam"]}>
        {d.linhas.map((l) => linha(l.nome, l.cadastradas, l.livres, l.conferir))}
        {linha("Total", soma("cadastradas"), soma("livres"), soma("conferir"), true)}
      </Tabela>
    </div>
  );
}
