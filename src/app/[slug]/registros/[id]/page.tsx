import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { TD, Tabela, Titulo } from "../../../ui";
import { Voltar } from "./voltar";

export default async function Registros({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, setores: await tx`select id::text, nome from app.setor order by ordem, nome`,
      servos: await tx`select s.id, s.setor_id::text, s.status, s.motivo, s.formacao1, s.formacao2, s.formacao3, s.motivo_falta1, s.motivo_falta2, s.motivo_falta3,
        p.nome, p.celular, t.nome as setor from app.servo s join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
        where s.edicao_id = ${id} order by p.nome` };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const setores = d.setores.map((s) => ({ id: s.id as string, nome: s.nome as string }));
  const faltas = d.servos.filter((s) => s.status === "ATIVO" && [s.formacao1, s.formacao2, s.formacao3].includes(false));
  const motivo = (nome: string, texto: string | null) => <details><summary className="cursor-pointer">{nome}</summary><p className="mt-1 text-xs text-[var(--ink-soft)]">{texto || "Nenhum motivo foi informado."}</p></details>;
  const tabela = (titulo: string, status: string, comSetor: boolean) => {
    const lista = d.servos.filter((s) => s.status === status);
    return (
      <Tabela titulo={`${titulo} (${lista.length})`} colunas={["Nome", "Setor", "Celular", ""]}>
        {lista.map((s) => <tr key={s.id}><td className={TD}>{motivo(s.nome, s.motivo)}</td><td className={TD}>{s.setor}</td><td className={TD}>{s.celular || "—"}</td>
          <td className={TD}>{editar && <Voltar slug={slug} edicao={id} servo={s.id} nome={s.nome} anterior={s.setor_id} setores={comSetor ? setores : undefined} />}</td></tr>)}
        {!lista.length && <tr><td colSpan={4} className={`${TD} text-[var(--ink-soft)]/40`}>Nenhum registro.</td></tr>}
      </Tabela>);
  };
  return (
    <div data-tela>
      <Titulo texto="Não / Desistências / Faltas na formação" sub={`${d.e.numero}º ${d.e.rotulo} · clique no nome para ver o motivo`} />
      {tabela("Falaram NÃO ao chamado", "RECUSOU", false)}
      {tabela("Desistiram", "DESISTIU", true)}
      <Tabela titulo={`Faltaram na formação (${faltas.length})`} colunas={["Nome", "Setor", "Celular", "Faltou em", "Motivo"]}>
        {faltas.map((s) => {
          const f = [1, 2, 3].filter((n) => s[`formacao${n}`] === false);
          return <tr key={s.id}><td className={TD}>{s.nome}</td><td className={TD}>{s.setor}</td><td className={TD}>{s.celular || "—"}</td>
            <td className={TD}>{f.map((n) => `${n}ª`).join(", ")}</td><td className={`${TD} text-xs`}>{f.map((n) => s[`motivo_falta${n}`] ? `${n}ª: ${s[`motivo_falta${n}`]}` : null).filter(Boolean).join(" · ") || "—"}</td></tr>;
        })}
        {!faltas.length && <tr><td colSpan={5} className={`${TD} text-[var(--ink-soft)]/40`}>Nenhum registro.</td></tr>}
      </Tabela>
    </div>
  );
}
