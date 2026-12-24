import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { salvarRecebidas } from "./acoes";
import { TD, Tabela, Titulo } from "../../../../ui";

export default async function ControleNucleos({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero || 'º ' || m.rotulo as nome from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, linhas: await tx`select n.id, n.nome, c.cadastradas, o.livres, o.conferir, r.recebidas as papel from app.nucleo n
      left join app.nucleo_recebidas r on r.nucleo_id = n.id and r.edicao_id = ${id}
      cross join lateral (select count(*)::int as cadastradas from app.participacao p where p.edicao_id = ${id} and p.nucleo_id = n.id) c
      cross join lateral (select count(*) filter (where f.status <> 'APROVADA')::int as livres,
          count(*) filter (where f.status in ('ENVIADA','DEVOLVIDA'))::int as conferir from app.ficha_online f where f.edicao_id = ${id} and f.nucleo_id = n.id) o
      order by n.nome`,
      sem: (await tx`select count(*)::int as n from app.participacao where edicao_id = ${id} and nucleo_id is null`)[0].n as number };
  });
  if (!d) notFound();
  const linhas: Record<string, any>[] = d.linhas.map((l: Record<string, any>) => {
    const recebeu = (l.papel as number | null) ?? l.cadastradas + l.livres;
    return { ...l, recebeu, faltam: Math.max(recebeu - l.cadastradas, 0), aMais: l.papel ? Math.max(l.cadastradas - recebeu, 0) : 0 };
  });
  const soma = (k: "recebeu" | "cadastradas" | "conferir" | "faltam") => linhas.reduce((n, l) => n + (l[k] as number), 0);
  return (
    <div data-tela className="max-w-4xl">
      <Link href={`/${slug}/fichas/${id}`} className="btn-link text-sm">← Fichas</Link>
      <Titulo texto="Controle de fichas por núcleo" sub={`${d.e.nome}. Recebeu = o número digitado; em branco, as fichas cadastradas mais os cartões ainda não usados. A conferir = preenchidas online e não aprovadas.`} />
      {d.sem > 0 && <p className="card p-3 mb-4 text-sm">{d.sem} ficha(s) cadastrada(s) sem núcleo não entram na conta.</p>}
      <Tabela colunas={["Núcleo", "Recebeu", "Papel (digitar)", "A conferir", "Cadastradas", "Faltam"]}>
        {linhas.map((l) => (
          <tr key={l.id}>
            <td className={TD}>{l.nome}</td><td className={TD}>{l.recebeu}</td>
            <td className={TD}><form action={salvarRecebidas.bind(null, slug, id)} className="flex gap-1"><input type="hidden" name="nucleo" value={l.id} />
              <input key={l.papel ?? ""} name="recebidas" type="number" min={0} max={9999} defaultValue={l.papel ?? ""} aria-label={`Fichas de papel de ${l.nome}`} className="input !w-24" /><button className="btn-link text-sm">OK</button></form></td>
            <td className={TD}>{l.conferir}</td><td className={TD}>{l.cadastradas}</td>
            <td className={TD}>{l.aMais ? <span className="text-[var(--signal)]" title="Mais fichas cadastradas do que recebidas: confira o núcleo das fichas ou o número digitado">+{l.aMais} a mais</span>
              : l.recebeu === 0 ? "—" : l.faltam === 0 ? "completo" : l.faltam}</td>
          </tr>
        ))}
        <tr className="bg-[var(--paper)] font-bold"><td className={TD}>Total</td><td className={TD}>{soma("recebeu")}</td><td className={TD}></td>
          <td className={TD}>{soma("conferir")}</td><td className={TD}>{soma("cadastradas")}</td><td className={TD}>{soma("faltam")}</td></tr>
      </Tabela>
    </div>
  );
}
