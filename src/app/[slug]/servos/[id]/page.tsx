import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao } from "../acoes";
import { Icon } from "../../../icones";
import { Adicionar, Escolha, Respostas, SetorCard } from "./controles";
import { Arrastavel, Chamar, Destino, Foto, PainelReferencia, Setas, type Referencia } from "./extras";
import { ChamarEvangelizacao } from "./chamar";
import { compararServos, deuSim, trocaveis } from "@/lib/ordem.mjs";

const FUNCOES = ["COORDENADOR", "AUXILIAR", "APOIO", "INTEGRANTE"];
const HORAS: [string, string][] = [["", "—"], ...Array.from({ length: 24 }, (_, h) => [String(h), `${String(h).padStart(2, "0")}:00 - ${String((h + 1) % 24).padStart(2, "0")}:00`] as [string, string])];
const COLUNAS = "@4xl:grid-cols-[minmax(0,1.7fr)_8.5rem_9.5rem_5.5rem_18rem]";

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (<div className="min-w-0"><span className="mb-1 block text-[0.65rem] font-medium uppercase tracking-wider text-[#8a92a8] @4xl:hidden">{rotulo}</span>{children}</div>);
}

export default async function Quadrante({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug, id } = await params;
  const busca = await searchParams;
  const { erro, regra } = busca;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar", "quadrante.setor"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const podeEditar = pode(permissoes, "quadrante.editar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    const edicoes = await tx`select x.id::text, x.numero || 'º ' || m.rotulo as nome from app.edicao x join app.modalidade m on m.valor = x.modalidade
      where x.id <> ${id} order by x.data_inicio desc nulls last, x.numero desc`;
    const ref = edicoes.find((x) => x.id === busca.ref)?.id as string | undefined;
    return {
      origens: pode(permissoes, "*") ? await tx`select x.id::text, x.numero || 'º ' || m.rotulo as nome, count(*)::int as total from app.participacao c
          join app.edicao x on x.id = c.edicao_id join app.modalidade m on m.valor = x.modalidade
          where x.id <> ${id} group by x.id, x.numero, x.data_inicio, m.rotulo order by x.data_inicio desc nulls last, x.numero desc` : [],
      e, edicoes, ref,
      fotos: new Set((await tx`select app.pessoas_com_foto()::text as id`).map((x) => x.id as string)),
      referencia: ref ? await tx`select s.id, s.pessoa_id, p.nome, s.setor_id, t.nome as setor, s.funcao, s.status, s.motivo from app.servo s
        join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id where s.edicao_id = ${ref} order by t.ordem, t.nome, p.nome` : [],
      setores: await tx`select id, nome from app.setor order by ordem, nome`,
      servos: await tx`select s.id, s.setor_id, s.funcao, s.status, s.confirmado, s.motivo, s.ordem, p.id as pessoa_id, p.nome, p.celular, p.camiseta, s.cerco_hora, coalesce(g.pago, false) as pago,
          app.missoes_de(p.id) as missoes,
          case when q.setor_id = s.setor_id and q.vezes >= 2 then q.vezes end as repetido,
          case when s.status = 'ATIVO' and ${!e.encerrada_em} then (select string_agg(i.texto, ' ') from app.impedimentos(p.id, s.edicao_id) i) end as impedimento
        from app.servo s join app.pessoa p on p.id = s.pessoa_id left join app.setor_seguido() q on q.pessoa_id = p.id left join app.servo_pagamento g on g.servo_id = s.id
        where s.edicao_id = ${id}
        order by array_position(array['COORDENADOR','AUXILIAR','APOIO','INTEGRANTE'], s.funcao), p.nome`,
      // coordenador que também serve em outra missão ainda aberta: só avisa, não impede
      emOutra: e.encerrada_em ? [] : await tx`select p.nome, string_agg(distinct x.numero || 'º ' || m.rotulo, ', ') as missoes
        from app.servo s join app.setor t on t.id = s.setor_id join app.pessoa p on p.id = s.pessoa_id
        join app.servo o on o.pessoa_id = s.pessoa_id and o.edicao_id <> s.edicao_id and o.status = 'ATIVO'
        join app.edicao x on x.id = o.edicao_id and x.encerrada_em is null join app.modalidade m on m.valor = x.modalidade
        where s.edicao_id = ${id} and s.status = 'ATIVO' and (s.funcao = 'COORDENADOR' or t.nome = 'COORDENADORES DA MISSÃO')
        group by p.nome order by p.nome`,
      pessoas: pode(permissoes, "*") ? await tx`select p.id::text, p.nome || coalesce(' (' || q.vezes || 'x seguidas em ' || q.setor || ')', '') as nome from app.pessoa p
          left join (select x.pessoa_id, x.vezes, t.nome as setor from app.setor_seguido() x join app.setor t on t.id = x.setor_id where x.vezes >= 2) q on q.pessoa_id = p.id
          where p.bloqueada_em is null and not exists (select 1 from app.servo s where s.pessoa_id = p.id and s.edicao_id = ${id})
        union all select 'f:' || f.id, f.nome_completo || ' (ex-campista)' from app.pre_ficha f
          where f.status = 'participou' and not exists (select 1 from app.pessoa p where p.pre_ficha_id = f.id)
        order by 2` : [],
    };
  });
  if (!d) notFound();
  const aberta = !d.e.encerrada_em, editar = podeEditar && aberta;
  const cadastrar = aberta && pode(permissoes, "*"); // incluir servos é só do administrador geral
  const marcar = aberta && (podeEditar || pode(permissoes, "quadrante.setor"));
  const enviar = acao.bind(null, slug, id);
  const q = String(busca.q ?? "").trim().slice(0, 100), filtro = busca.setor ?? "";
  const chave = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const ativos = d.servos.filter((s) => s.status === "ATIVO");
  const fora = d.servos.filter((s) => s.status !== "ATIVO");
  const pessoas = d.pessoas.map((p) => ({ id: p.id as string, nome: p.nome as string }));
  const comparando = editar && !!d.ref;
  const missao = `${d.e.numero}º ${d.e.rotulo}`;
  return (<div data-tela className={`mx-auto w-full ${comparando ? "max-w-[100rem]" : "max-w-6xl"}`}>
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Quadrante de Servos</h1>
        <p className="mt-1 text-sm text-[#697089]">Organize os servos da missão por setor · {d.e.numero}º {d.e.rotulo}{!aberta && " (encerrada)"}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(podeEditar || pode(permissoes, "quadrante.ver")) && <a href={`/${slug}/servos/${id}/exportar`} className="qd-btn qd-btn-ghost px-4 py-2.5"><Icon name="download" className="h-4 w-4" />Excel</a>}
        {editar && !d.ref && d.edicoes.length > 0 && <Link href={`/${slug}/servos/${id}?ref=${d.edicoes[0].id}`} className="qd-btn qd-btn-ghost px-4 py-2.5"><Icon name="compare" className="h-4 w-4" />Comparar edições</Link>}
        {pode(permissoes, "*") && <Link href={`/${slug}/pessoas`} className="qd-btn qd-btn-cta px-4 py-2.5"><Icon name="plus" className="h-4 w-4" />Novo servo</Link>}
      </div>
    </div>
    <div className="qd-surface mb-6 flex flex-wrap items-center justify-between gap-4 p-3 sm:p-4">
      <form className="flex w-full flex-wrap gap-2.5 lg:w-auto lg:flex-1">
        <div className="relative w-full sm:w-auto sm:min-w-64 sm:flex-1 sm:max-w-sm">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9aa1b5]"><Icon name="search" className="h-4 w-4" /></span>
          <input name="q" defaultValue={q} placeholder="Buscar por nome do servo..." className="qd-field !pl-9" />
        </div>
        <select name="setor" defaultValue={filtro} className="qd-field sm:!w-auto sm:min-w-52">
          <option value="">Todos os setores</option>
          {d.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        <button className="qd-btn cursor-pointer bg-ink px-5 py-2.5 text-white">Filtrar</button>
      </form>
      <div className="flex items-center gap-3 sm:border-l sm:border-[#eef0f5] sm:pl-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef1f8] text-ink"><Icon name="users" className="h-5 w-5" /></span>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-ink"><span className="font-mono text-lg">{ativos.length}</span> {ativos.length === 1 ? "servo cadastrado" : "servos cadastrados"}</div>
          <div className="text-xs text-[#8a92a8]">Total em todos os setores</div>
        </div>
      </div>
    </div>
    {d.emOutra.length > 0 && (<div role="alert" className="mb-4 rounded-xl border border-amber/30 bg-[#f7ece0] px-4 py-3 text-sm text-ink-soft">
      <p className="italic">“A messe é grande, mas os operários são poucos” (Lc 10,2). Recomendamos confiar a coordenação a quem não está em outra missão em andamento:</p>
      <ul className="mt-1">{d.emOutra.map((x) => <li key={x.nome}><strong>{x.nome}</strong> já está servindo no {x.missoes}.</li>)}</ul></div>)}
    {erro && <p className="mb-4 rounded-xl bg-[#f7e6e3] px-4 py-3 text-sm text-signal">Não foi possível aplicar. Cada pessoa serve em um só setor.</p>}
    {regra && (<div className="mb-4 rounded-xl bg-[#f7e6e3] px-4 py-3 text-sm text-signal"><p>{regra}</p>
      {pode(permissoes, "*") && busca.acao && (busca.pessoa || busca.id) && (
        <form action={enviar} className="mt-2 flex flex-wrap gap-2">
          {["acao", "pessoa", "id", "setor", "funcao", "resposta"].map((k) => busca[k] ? <input key={k} type="hidden" name={k} value={busca[k]} /> : null)}
          <input name="autorizou" required minLength={3} maxLength={150} placeholder="Quem autorizou" className="input !w-64" /><button className="qd-btn qd-btn-ghost">Liberar e aplicar</button>
          <p className="w-full text-xs">A liberação vale para geladeira, liderança anterior e intervalo de 3 meses; neocampista não pode ser liberado.</p></form>)}</div>)}
    <div className={comparando ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]" : ""}><div className="min-w-0">
    {cadastrar && <ChamarEvangelizacao slug={slug} edicao={id} origens={d.origens as never} />}
    {d.setores.filter((setor) => !filtro || setor.id === filtro).map((setor) => {
      const todos = ativos.filter((s) => s.setor_id === setor.id).sort(compararServos);
      const lista = todos.filter((s) => !q || chave(s.nome).includes(chave(q)));
      if (q && !lista.length) return null;
      const incluir = cadastrar && <Adicionar setor={setor.nome} setorId={setor.id} enviar={enviar} pessoas={pessoas} />;
      return (<Destino key={setor.id} slug={slug} edicao={id} setor={setor.id} ativo={editar}><SetorCard key={`${setor.id}-${!!(filtro || q)}`} titulo={setor.nome} quantidade={lista.length} iniciarAberto={!!(filtro || q)} acao={incluir}>
        {!lista.length ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3f5fb] text-[#8a92a8]"><Icon name="inbox" className="h-6 w-6" /></span>
            <p className="text-sm text-[#697089]">Este setor ainda não possui servos.</p>
          </div>
        ) : (
          <div className="@container">
            <div className={`hidden border-b border-[#eef0f5] bg-[#fafbfd] px-4 py-2 text-[0.68rem] font-medium uppercase tracking-wider text-[#8a92a8] @4xl:grid @4xl:gap-x-4 ${COLUNAS}`}>
              <span>Nome</span><span>Função</span><span>Cerco</span><span>Pago</span><span className="text-right">Ações</span>
            </div>
            <div className="divide-y divide-[#eef0f5]">
              {lista.map((s) => {
                const onde = { slug, edicao: id, servo: s.id as string };
                const fone = String(s.celular ?? "").replace(/\D/g, "");
                const i = todos.indexOf(s);
                return (
                  <Arrastavel key={s.id} id={s.id} ativo={editar} data-nome={s.nome} className={`grid grid-cols-2 gap-x-3 gap-y-3 px-4 py-4 transition-colors hover:bg-[#fafbfd] @4xl:items-center @4xl:gap-x-4 @4xl:gap-y-0 @4xl:py-2.5 ${COLUNAS}`}>
                    <div className="col-span-2 flex min-w-0 items-center gap-3 @4xl:col-span-1">
                      {editar && <Setas slug={slug} edicao={id} servo={s.id} nome={s.nome} sobe={i > 0 && trocaveis(todos[i - 1], s)} desce={i < todos.length - 1 && trocaveis(s, todos[i + 1])} />}
                      <Foto slug={slug} pessoa={s.pessoa_id} nome={s.nome} tem={d.fotos.has(s.pessoa_id)} />
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate text-sm font-medium text-ink">{s.nome}</span>
                        {fone && <a href={`https://wa.me/${fone.length <= 11 ? "55" : ""}${fone}`} target="_blank" rel="noopener noreferrer" title="Abrir conversa no WhatsApp" className="whitespace-nowrap font-mono text-[0.7rem] text-sky hover:underline">{s.celular}</a>}
                        {s.missoes <= 1
                          ? <span className="whitespace-nowrap rounded-full bg-[#e6f2ea] px-2 py-0.5 font-mono text-[0.65rem] font-medium text-[#2f6b45]">1 servir</span>
                          : <span className="whitespace-nowrap rounded-full bg-[#faf3e0] px-2 py-0.5 font-mono text-[0.65rem] font-medium text-[#8a6616]">{s.missoes}ª missão</span>}
                        {s.impedimento && <span title={s.impedimento} className="whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-[0.65rem] font-semibold text-red-800">⛔ impedimento</span>}
                        {s.repetido && <span className="whitespace-nowrap rounded-full bg-sky-100 px-2 py-0.5 text-[0.65rem] font-semibold text-sky-900">{s.repetido}x neste setor</span>}
                      </div>
                    </div>
                    <Campo rotulo="Função"><Escolha onde={onde} campo="funcao" valorInicial={s.funcao} desativado={!editar} opcoes={FUNCOES.map((f) => [f, f])} /></Campo>
                    <Campo rotulo="Cerco"><Escolha onde={onde} campo="cerco" valorInicial={String(s.cerco_hora ?? "")} desativado={!editar} opcoes={HORAS} /></Campo>
                    <Campo rotulo="Pago"><Escolha onde={onde} campo="pago" valorInicial={s.pago ? "sim" : "nao"} desativado={!editar} opcoes={[["sim", "Sim"], ["nao", "Não"]]} /></Campo>
                    <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-end gap-1 border-t border-[#eef0f5] pt-3 @4xl:col-span-1 @4xl:border-0 @4xl:pt-0">
                      {aberta && !deuSim(s) && <Chamar nome={s.nome} missao={missao} setor={setor.nome} />}
                      {marcar && <Respostas onde={onde} confirmado={s.confirmado} nome={s.nome} editar={editar} />}
                    </div>
                  </Arrastavel>);
              })}
            </div>
          </div>
        )}
        {editar && todos.some((s) => s.funcao === "INTEGRANTE") && (
          <details className="border-t border-[#eef0f5] px-4 py-2 text-xs"><summary className="cursor-pointer text-[#8a92a8]">Excluir integrantes</summary>
            <form action={enviar} className="mt-2 flex flex-wrap items-center gap-2"><input type="hidden" name="acao" value="integrantes" /><input type="hidden" name="setor" value={setor.id} />
              <label className="flex items-center gap-2"><input type="checkbox" required /> Excluir os {todos.filter((s) => s.funcao === "INTEGRANTE").length} integrantes deste setor. Coordenadores, auxiliares e apoio ficam. Não dá para desfazer.</label>
              <button className="qd-btn qd-btn-ghost text-signal">Excluir</button></form></details>)}
      </SetorCard></Destino>);
    })}
    {fora.length > 0 && (<div className="card mt-6 px-4 py-3"><p className="text-sm font-medium text-ink">Disseram não ou desistiram ({fora.length})</p>
      <ul className="mt-2 space-y-1 text-sm">{fora.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-2"><span>{s.nome} · {s.status === "RECUSOU" ? "disse não" : "desistiu"}{s.motivo ? `: ${s.motivo}` : ""}</span>
        {marcar && <Respostas onde={{ slug, edicao: id, servo: s.id }} confirmado={false} nome={s.nome} editar={editar} />}</li>)}</ul></div>)}
    </div>
    {comparando && <PainelReferencia incluir={cadastrar} slug={slug} edicao={id} atual={d.ref!} edicoes={d.edicoes.map((x) => ({ id: x.id, nome: x.nome }))}
      servos={[...d.referencia] as unknown as Referencia[]} presentes={d.servos.map((s) => s.pessoa_id)} />}
    </div>
  </div>);
}
