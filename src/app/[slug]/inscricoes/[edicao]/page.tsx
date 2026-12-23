import { ligarConjuges } from "@/lib/conjuges.mjs";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao } from "../acoes";

const MOTIVO: Record<string, string> = { cpf: "mesmo CPF", nome: "mesmo nome", celular: "mesmo celular" };

export default async function Triagem({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string }>; searchParams: Promise<{ ok?: string; aviso?: string; status?: string; q?: string; disp?: string }>;
}) {
  const { slug, edicao } = await params;
  const sp = await searchParams;
  const { ok, aviso } = sp;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const editar = pode(permissoes, "quadrante.editar"), admin = pode(permissoes, "*");
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.servir_aberto, e.servir_codigo, e.servir_datas, m.rotulo from app.edicao e
      join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    if (!e) return null;
    return { e,
      setores: await tx`select id, nome from app.setor order by ordem, nome`,
      candidatos: await tx`select c.id, c.nome, c.cpf, c.dados, c.status, c.servo_id, to_char(c.enviado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as enviado from app.candidato c
        where c.edicao_id = ${edicao} order by array_position(array['PENDENTE','APROVADO','RECUSADO'], c.status), c.enviado_em`,
      parecidas: await tx`select c.id as candidato, p.id::text, p.nome, app.geladeira_ate(p.id)::text as gelo, p.bloqueada_em,
          case when regexp_replace(coalesce(p.cpf,''), '[^0-9]', '', 'g') = c.cpf then 'cpf'
               when app.chave_local(p.nome) = app.chave_local(c.nome) then 'nome' else 'celular' end as motivo,
          (select string_agg(h.numero || 'º ' || h.rotulo || ' ' || h.setor, ', ') from app.historico_pessoa(p.id) h) as historico
        from app.candidato c join app.pessoa p on regexp_replace(coalesce(p.cpf,''), '[^0-9]', '', 'g') = c.cpf
          or app.chave_local(p.nome) = app.chave_local(c.nome) or regexp_replace(coalesce(p.celular,''), '[^0-9]', '', 'g') = c.dados->>'celular'
        where c.edicao_id = ${edicao} and c.status = 'PENDENTE' order by 6`,
    };
  });
  if (!d) notFound();
  const h = await headers();
  const link = d.e.servir_codigo ? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/${slug}/servir/${d.e.servir_codigo}` : "";
  const botao = acao.bind(null, slug, edicao);
  const aberta = !d.e.encerrada_em;
  const oculto = (tipo: string, id: string) => (<><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="candidato" value={id} /></>);
  const status = sp.status ?? "PENDENTE", q = (sp.q ?? "").trim().toLowerCase();
  const naoFez = (c: Record<string, any>) =>
    c.dados.respostas.some((r: { titulo: string; valor: unknown }) => /fez algum acampamento/i.test(r.titulo) && r.valor === "Não");
  // casais: liga quem informou o cônjuge que também se inscreveu (celular ou nome)
  const pares = ligarConjuges(d.candidatos.map((c) => ({ id: c.id as string, nome: c.nome as string, ...(c.dados as object) })));
  const inscrito = new Map(d.candidatos.map((c) => [c.id as string, c]));
  const conta = (s: string) => d.candidatos.filter((c) => c.status === s).length;
  const abas = [["PENDENTE", `Pendentes (${conta("PENDENTE")})`], ["APROVADO", `Aprovados (${conta("APROVADO")})`],
    ["RECUSADO", `Recusados (${conta("RECUSADO")})`], ["TODOS", `Todos (${d.candidatos.length})`]];
  const visiveis = d.candidatos.filter((c) => (status === "TODOS" || c.status === status)
    && (!q || c.nome.toLowerCase().includes(q)) && (!sp.disp || (sp.disp === "sim") === Boolean(c.dados.disponivel)));
  const impedidos = d.candidatos.filter(naoFez).length;
  const alerta = "rounded bg-[var(--signal-soft)] px-3 py-2 text-sm font-medium text-[var(--signal)]";

  return (
    <div data-tela className="max-w-4xl">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="page-title">Inscrição de servos</h1>
        <span className="flex gap-2"><a href={`/${slug}/inscricoes/${edicao}/exportar`} className="qd-btn qd-btn-ghost text-sm">Exportar Excel</a><Link href={`/${slug}/servos/${edicao}`} className="btn-link px-3 py-2 text-sm">Ver quadrante</Link></span>
      </div>
      <p className="text-sm text-[var(--ink-soft)]/80 mb-4">
        {d.e.numero}º {d.e.rotulo} · {d.e.servir_aberto ? "recebendo candidaturas" : "candidaturas fechadas"} · {d.candidatos.filter((c) => !c.dados.disponivel).length} indisponíveis
        {impedidos > 0 && <span className="text-[var(--signal)] font-medium"> · {impedidos} não fizeram acampamento (não podem servir)</span>}
      </p>
      {ok && <p className="card p-3 mb-4 text-sm font-medium">Salvo.</p>}
      {aviso && <p role="alert" className={`${alerta} mb-4`}>{aviso}</p>}

      {editar && aberta && (
        <div className="card p-4 mb-6">
          <h2 className="font-medium text-[var(--ink)] mb-1">Formulário público</h2>
          <p className="text-sm text-[var(--ink-soft)]/80 mb-3">
            Link para quem quer servir em {d.e.numero}º {d.e.rotulo}. Fechado, quem abrir o link vê “inscrições encerradas”.
          </p>
          <form action={botao} className="flex flex-wrap gap-2 text-sm">
            <input type="hidden" name="acao" value="config" />
            <input name="datas" aria-label="Datas" defaultValue={d.e.servir_datas ?? ""} maxLength={80} placeholder="Datas (ex.: 10 a 12 de abril)" className="input w-64" />
            <select name="aberto" aria-label="Situação" defaultValue={d.e.servir_aberto ? "1" : "0"} className="input w-32">
              <option value="1">Aberta</option><option value="0">Fechada</option>
            </select>
            <button className="btn-primary px-3 py-1.5">Salvar</button>
          </form>
          {link && <p className="mt-2 text-xs font-mono break-all"><a href={link}>{link}</a></p>}
        </div>
      )}

      <nav className="flex flex-wrap gap-3 mb-4 text-sm border-b border-[var(--line)]">
        {abas.map(([valor, rotulo]) => (
          <Link key={valor} href={`/${slug}/inscricoes/${edicao}?status=${valor}`}
            className={`px-1 pb-2 ${status === valor ? "border-b-2 border-[var(--sky)] font-medium text-[var(--ink)]" : "text-[var(--ink-soft)]/70"}`}>
            {rotulo}
          </Link>
        ))}
      </nav>

      <form className="flex flex-wrap gap-2 mb-4 text-sm">
        <input type="hidden" name="status" value={status} />
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nome" className="input w-48" />
        <select name="disp" aria-label="Disponibilidade" defaultValue={sp.disp ?? ""} className="input w-44">
          <option value="">Disponível: todos</option><option value="sim">Só disponíveis</option><option value="nao">Só indisponíveis</option>
        </select>
        <button className="btn-link px-3">Filtrar</button>
      </form>

      {visiveis.length === 0 && <p className="text-sm text-[var(--ink-soft)]/70">Nenhum candidato neste filtro.</p>}
      <div className="space-y-3">
        {visiveis.map((c) => {
          const parecidas = d.parecidas.filter((p) => p.candidato === c.id);
          const impedido = naoFez(c), pendente = c.status === "PENDENTE";
          const gelo = parecidas.find((p) => p.gelo), bloqueio = parecidas.find((p) => p.bloqueada_em);
          return (
            <div key={c.id} className={`card p-4 space-y-2 ${impedido || gelo || bloqueio ? "border border-[var(--signal)]/50" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-[var(--ink)]">
                    {c.nome}{" "}
                    <span className="text-xs font-normal text-[var(--ink-soft)]/70">
                      {c.status === "APROVADO" ? (c.servo_id ? "· aprovado" : "· aprovado e depois retirado") : c.status === "RECUSADO" ? "· recusado" : ""}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--ink-soft)]/80">
                    {c.dados.celular} · CPF {c.cpf} · {c.dados.disponivel ? "disponível" : "indisponível"} · {c.enviado}
                  </p>
                </div>
                {editar && aberta && (
                  <div className="flex gap-2 text-sm">
                    {pendente && <form action={botao}>{oculto("recusar", c.id)}<button className="btn-link">Recusar</button></form>}
                    {(c.status === "RECUSADO" || (c.status === "APROVADO" && !c.servo_id)) && <form action={botao}>{oculto("reabrir", c.id)}<button className="btn-link">Reabrir</button></form>}
                  </div>
                )}
              </div>

              {bloqueio && <p role="alert" className="rounded bg-red-100 px-3 py-2 text-sm font-medium text-red-800">Há um cadastro bloqueado com estes dados: {bloqueio.nome}.</p>}
              {gelo && <p role="alert" className={alerta}>🧊 {gelo.nome} está na geladeira até {gelo.gelo.split("-").reverse().join("/")}.</p>}
              {impedido && <p role="alert" className={alerta}>⚠ Não fez acampamento. Respondeu “Não” em “Você fez algum acampamento?”.</p>}
              {pares.has(c.id) && (
                <p className="text-sm">Cônjuge inscrito: <strong>{inscrito.get(pares.get(c.id)!)?.nome}</strong> ({String(inscrito.get(pares.get(c.id)!)?.status).toLowerCase()})</p>
              )}
              {c.dados.casado && (
                <p className="text-sm">Cônjuge informado: {c.dados.conjugeNome}, {c.dados.conjugeCelular} · campista: <strong>{c.dados.conjugeCampista ? "Sim" : "Não"}</strong></p>
              )}

              {c.dados.respostas.length > 0 && (
                <details className="text-sm">
                  <summary className="btn-link cursor-pointer">Ver respostas ({c.dados.respostas.length})</summary>
                  <dl className="mt-2 divide-y divide-[var(--line)] rounded border border-[var(--line)]">
                    {c.dados.respostas.map((r: { titulo: string; valor: string | string[] }, i: number) => (
                      <div key={i} className="px-3 py-1.5">
                        <dt className="text-[var(--ink-soft)]/70 text-xs">{r.titulo}</dt>
                        <dd>{[r.valor].flat().join(", ")}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}

              {admin && aberta && pendente && !impedido && c.dados.disponivel && (
                <details className="text-sm">
                  <summary className="btn-primary inline-block cursor-pointer list-none px-3 py-1.5">Aprovar</summary>
                  <form action={botao} className="mt-2 rounded border border-[var(--line)] p-3 space-y-3">
                    {oculto("aprovar", c.id)}
                    <label className="block">
                      <span className="font-medium">Setor</span>
                      <select name="setor" required className="input mt-1">
                        <option value="">Escolha o setor…</option>
                        {d.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                      </select>
                    </label>
                    <fieldset className="space-y-1">
                      <legend className="font-medium">Quem é essa pessoa no cadastro?</legend>
                      {parecidas.map((p) => (
                        <label key={p.id} className="flex items-start gap-2">
                          <input type="radio" name="pessoa" value={p.id} defaultChecked={p.motivo === "cpf"} className="mt-1" />
                          <span>
                            {p.nome} <span className="text-xs text-[var(--ink-soft)]/70">({MOTIVO[p.motivo]})</span>
                            {p.historico && <span className="block text-xs text-[var(--ink-soft)]/70">{p.historico}</span>}
                          </span>
                        </label>
                      ))}
                      <label className="flex items-center gap-2"><input type="radio" name="pessoa" value="" defaultChecked={!parecidas.length} /> Criar pessoa nova</label>
                      {parecidas.length > 0 && <label className="flex items-center gap-2"><input type="checkbox" name="homonimo" value="1" /> Se for nova: é outra pessoa</label>}
                    </fieldset>
                    {admin && (
                      <label className="block">
                        <span className="font-medium">Liberação, se precisar (quem autorizou)</span>
                        <input name="autorizou" maxLength={150} className="input mt-1" />
                      </label>
                    )}
                    <button className="btn-primary px-3 py-1.5">Confirmar</button>
                  </form>
                </details>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
