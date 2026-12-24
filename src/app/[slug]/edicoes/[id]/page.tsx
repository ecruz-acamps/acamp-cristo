import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { STATUS } from "@/lib/prefichas.mjs";
import { acao, excluir } from "../acoes";
import { Aviso, Tabela, TD, Titulo } from "../../../ui";

export default async function Edicao({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string; q?: string; todas?: string }>;
}) {
  const { slug, id } = await params;
  const { erro, q = "", todas } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.*, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    const busca = `%${q.trim().slice(0, 80)}%`;
    return {
      e,
      antigos: !e.encerrada_em || !q.trim() ? [] : await tx`select f.id, f.nome_completo as nome, f.cidade, f.uf, f.dados->>'bairro' as bairro, f.status from app.pre_ficha f
        where (${!!todas} or f.modalidade = ${e.modalidade}) and not exists (select 1 from app.participacao x where x.edicao_id = ${id} and x.pre_ficha_id = f.id)
          and concat_ws(' ', f.nome_completo, f.cidade, f.dados->>'bairro', f.telefone) ilike ${busca}
        order by f.nome_completo limit 50`,
      tribos: await tx`select id, nome, cor from app.tribo order by nome`,
      pessoas: await tx`select f.id, f.nome_completo as nome, f.dados->>'sexo' as sexo, f.status, p.tribo_id
        from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${id} order by f.nome_completo`,
      candidatos: await tx`select f.id, f.nome_completo as nome, f.status, p.posicao, app.preferencia_ativa(f.id) as preferencia from app.pre_ficha f
        left join app.posicoes() p on p.id = f.id
        where f.modalidade = ${e.modalidade} and f.status in ('aguardando','em_contato','confirmado')
          and not exists (select 1 from app.participacao x join app.edicao y on y.id = x.edicao_id
                          where x.pre_ficha_id = f.id and y.encerrada_em is null)
        order by (f.status = 'confirmado') desc, (app.preferencia_ativa(f.id) is not null) desc, p.posicao`,
    };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "prefichas.editar") && !d.e.encerrada_em;
  const enviar = acao.bind(null, slug, id);
  const contar = (lista: typeof d.pessoas[number][]) =>
    `${lista.length} (${lista.filter((p) => p.sexo === "masculino").length} H, ${lista.filter((p) => p.sexo === "feminino").length} M)`;
  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto={`${d.e.numero}º ${d.e.rotulo}`} sub={`${d.e.encerrada_em ? "Encerrada" : "Aberta"} · ${contar([...d.pessoas])}`}>
        <Link href={`/${slug}/tribos/${id}`} className="qd-btn qd-btn-ghost text-sm">Sorteio, líderes e travas</Link>
        <Link href={`/${slug}/fichas/${id}`} className="qd-btn qd-btn-ghost text-sm">Fichas</Link>
      </Titulo>
      {erro && <Aviso erro>{erro === "trava" ? "Trava de separação: há alguém nessa tribo de quem a pessoa deve ficar separada." : erro === "numero" ? "O número digitado não confere. A edição não foi excluída." : "Não foi possível aplicar. Atualize a página e confira."}</Aviso>}
      <div className="flex flex-wrap gap-2 mb-6 text-sm">
        {d.tribos.map((t) => <span key={t.id} className="card px-3 py-2 flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full" style={{ background: t.cor }} />{t.nome}: {contar(d.pessoas.filter((p) => p.tribo_id === t.id))}</span>)}
        <span className="card px-3 py-2">Sem tribo: {contar(d.pessoas.filter((p) => !p.tribo_id))}</span>
      </div>
      {d.e.encerrada_em && pode(permissoes, "*") && (
        <details className="card p-4 mb-4">
          <summary className="cursor-pointer text-sm font-medium text-[var(--signal)]">Reabrir missão</summary>
          <form className="mt-3 space-y-3" action={enviar}><input type="hidden" name="acao" value="reabrir" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirmo" required /> Os neocampistas voltam a “Confirmado” e os servos deixam de contar como quem já serviu nesta missão.</label>
            <button className="btn-primary px-4 py-2 text-sm">Reabrir</button></form>
        </details>
      )}
      <Tabela colunas={["Nome", "Tribo", ""]}>
        {d.pessoas.map((p) => (
          <tr key={p.id}>
            <td className={TD}><Link href={`/${slug}/prefichas/${p.id}`} className="hover:underline">{p.nome}</Link></td>
            <td className={TD}>{editar ? (
              <form action={enviar} className="flex items-center gap-1"><input type="hidden" name="acao" value="tribo" /><input type="hidden" name="ficha" value={p.id} />
                <select key={p.tribo_id ?? ""} name="tribo" aria-label={`Tribo de ${p.nome}`} defaultValue={p.tribo_id ?? ""} className="text-xs border border-[var(--line)] rounded px-1 py-1 bg-[var(--card)]"><option value="">—</option>{d.tribos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
                <button className="text-xs font-semibold">OK</button></form>
            ) : d.tribos.find((t) => t.id === p.tribo_id)?.nome ?? "—"}</td>
            <td className={`${TD} text-right`}>{editar && <form action={enviar}><input type="hidden" name="acao" value="retirar" /><input type="hidden" name="ficha" value={p.id} /><button className="text-sm text-[var(--signal)]">Retirar</button></form>}
              {d.e.encerrada_em && pode(permissoes, "prefichas.editar") && <form action={enviar}><input type="hidden" name="acao" value="desfazer" /><input type="hidden" name="ficha" value={p.id} /><button className="text-sm text-[var(--signal)]">Remover registro</button></form>}</td>
          </tr>
        ))}
      </Tabela>
      {d.e.encerrada_em && pode(permissoes, "prefichas.editar") && (
        <div className="card p-4 mb-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Registrar quem fez</h2>
          <form className="flex flex-wrap items-center gap-2 text-sm"><input name="q" defaultValue={q} placeholder="Nome, cidade, bairro ou telefone" aria-label="Buscar" required className="input w-full sm:w-80" />
            <label className="flex items-center gap-1"><input type="checkbox" name="todas" value="1" defaultChecked={!!todas} /> outras modalidades</label><button className="btn-primary px-4 py-2">Buscar</button></form>
          {d.antigos.map((f) => (
            <form key={f.id} action={enviar} className="flex flex-wrap items-center gap-2 text-sm"><input type="hidden" name="acao" value="registrar" /><input type="hidden" name="ficha" value={f.id} />
              <span className="min-w-60">{f.nome} <span className="text-xs text-[var(--ink-soft)]/70">{f.cidade}/{f.uf}{f.bairro ? ` · ${f.bairro}` : ""} · {(STATUS as Record<string, string>)[f.status]}</span></span>
              <select name="tribo" aria-label={`Tribo de ${f.nome}`} className="input !w-40"><option value="">Sem tribo</option>{d.tribos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
              <button className="btn-link">Fez</button></form>
          ))}
          {q.trim() && !d.antigos.length && <p className="text-sm text-[var(--ink-soft)]/70">Nenhuma ficha encontrada.</p>}
        </div>)}
      {editar && (<>
        <div className="card p-4 mb-4">
          <h2 className="font-medium text-[var(--ink)] mb-2">Incluir pessoa</h2>
          <form className="flex flex-wrap gap-2" action={enviar}><input type="hidden" name="acao" value="incluir" />
            <select name="ficha" aria-label="Pessoa" required className="input w-full sm:w-96"><option value="">Selecione</option>{d.candidatos.map((c) =>
              <option key={c.id} value={c.id}>{c.preferencia ? "★ " : ""}{c.nome} — {(STATUS as Record<string, string>)[c.status]}{c.posicao ? ` (${c.posicao}º da fila)` : ""}</option>)}</select>
            <button className="btn-primary px-4 py-2 text-sm">Incluir</button></form>
        </div>
        {pode(permissoes, "*") && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-medium text-[var(--signal)]">Encerrar edição</summary>
          <form className="mt-3 space-y-3" action={enviar}><input type="hidden" name="acao" value="encerrar" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirmo" required /> Todos os confirmados passam a “Já participou”. Só o administrador consegue reabrir.</label>
            <button className="btn-primary px-4 py-2 text-sm">Encerrar</button></form>
        </details>
        )}
      </>)}
      {pode(permissoes, "*") && (
        <details className="card p-4 mt-4">
          <summary className="cursor-pointer text-sm font-medium text-[var(--signal)]">Excluir edição</summary>
          <form className="mt-3 space-y-3" action={excluir.bind(null, slug, id)}>
            <p className="text-sm">Use só para uma edição criada por engano. Apaga o quadrante, as tribos, as fichas online e os pagamentos dela. As pessoas e as pré-fichas ficam: quem estava {d.e.encerrada_em ? "como “Já participou” volta a “Confirmado”" : "confirmado volta para a fila"}. Não dá para desfazer.</p>
            <label className="block text-sm">Para confirmar, digite o número da edição ({d.e.numero}):
              <input name="numero" required inputMode="numeric" autoComplete="off" className="input ml-2 w-24" /></label>
            <button className="btn-primary px-4 py-2 text-sm">Excluir definitivamente</button></form>
        </details>
      )}
    </div>
  );
}
