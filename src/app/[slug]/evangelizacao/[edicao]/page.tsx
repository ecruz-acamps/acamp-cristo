import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregar, SETOR } from "@/lib/evang-dados";
import { pode } from "@/lib/permissoes.mjs";
import { acao, acaoCidade } from "../acoes";

export default async function Evangelizacao({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string }>; searchParams: Promise<{ aviso?: string }>;
}) {
  const { slug, edicao } = await params;
  const { aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.evang_fechada, e.fichas_evang_liberadas_em as liberadas, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e, anexos: (await tx`select count(*)::int as n from app.evang_anexos(${edicao})`)[0].n as number, ...(await carregar(tx, edicao)) } : null;
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const mexer = editar && !d.e.evang_fechada;
  const enviar = acao.bind(null, slug, edicao);
  const travada = !mexer;
  const selo = (texto: string, perigo = true) => (
    <span className={`rounded-full px-2 py-0.5 text-xs border ${perigo ? "bg-[var(--signal-soft)] text-[var(--signal)] border-[var(--signal)]/30" : "bg-[var(--sky)]/10 text-[var(--ink)] border-[var(--sky)]/30"}`}>{texto}</span>);
  const ocultos = (tipo: string, id: string) => (<><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="id" value={id} /></>);
  const botao = (tipo: string, texto: string, classe = "btn-link text-sm px-2 py-2", id = "") => (
    <form action={enviar} className="naoimprime inline-block">{ocultos(tipo, id)}<button className={classe}>{texto}</button></form>);
  const mover = (tipo: "membro" | "casa", id: string, atual: string | null) => !travada && (
    <form action={enviar} className="naoimprime inline-flex items-center gap-1">{ocultos(tipo, id)}
      <select name="equipe" defaultValue={atual ?? ""} aria-label={tipo === "membro" ? "Equipe do servo" : "Equipe da casa"}
        className="text-xs border border-[var(--line)] rounded px-1 py-0.5 bg-[var(--card)]">
        <option value="">{tipo === "membro" ? "Sem equipe" : "Sem equipe (solta)"}</option>
        {d.equipes.map((q) => <option key={q.id} value={q.id}>{q.nome}</option>)}
      </select>
      <button className="text-xs font-semibold">OK</button></form>);
  const servo = (m: (typeof d.servos)[number]) => (
    <li key={m.id} className="flex flex-wrap items-center gap-3 text-sm">
      <span>{m.nome}{m.funcao !== "INTEGRANTE" && ` (${String(m.funcao).toLowerCase()})`}</span>
      <span className="text-xs text-[var(--ink-soft)]/60">{m.cidade ?? "sem cidade"} · {m.celular ?? "sem telefone"}</span>
      {travada ? (m.tem_carro && selo("carro", false)) : (
        <form action={enviar} className="naoimprime inline">{ocultos("carro", m.id)}<input type="hidden" name="carro" value={m.tem_carro ? "0" : "1"} />
          <button aria-pressed={Boolean(m.tem_carro)} className="text-xs text-[var(--ink-soft)]">{m.tem_carro ? "☑" : "☐"} carro</button></form>)}
      {mover("membro", m.id, m.equipe_id)}
    </li>);
  const semEquipe = d.servos.filter((x) => !x.equipe_id), soltas = d.casas.filter((c) => !c.equipe_id);
  const distribuidas = d.casas.length - soltas.length;
  const porCidade = [...d.casas.reduce((m, c) => m.set(c.cidade || "sem cidade", (m.get(c.cidade || "sem cidade") ?? 0) + 1), new Map<string, number>())];

  return (
    <div data-tela>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h1 className="page-title">Evangelização: equipes e casas</h1>
        {d.equipes.length > 0 && (<span className="naoimprime flex flex-wrap gap-2">
          <Link href={`/${slug}/evangelizacao/${edicao}/imprimir`} className="qd-btn qd-btn-ghost text-sm">Imprimir lista das equipes</Link>
          {d.e.evang_fechada && <Link href={`/${slug}/evangelizacao/${edicao}/imprimir?casas=1`} className="qd-btn qd-btn-ghost text-sm">Imprimir as folhas das equipes</Link>}
          <a href={`/${slug}/evangelizacao/${edicao}/exportar`} className="qd-btn qd-btn-ghost text-sm">Exportar equipes (.xlsx)</a>
        </span>)}
      </div>
      <p className="text-sm text-[var(--ink-soft)]/70 mb-4">
        {d.e.numero}º {d.e.rotulo} · Equipes de 3 com carro; as casas são repartidas na proporção dos carros de cada equipe e nenhuma equipe visita a cidade de um dos seus membros.
      </p>

      {aviso && <p role="alert" className="card p-3 mb-4 text-sm font-medium text-[var(--signal)]">{aviso}</p>}
      {d.e.evang_fechada && <div className="card p-3 mb-4 text-sm text-[var(--ink)] border border-[var(--sky)]/40">Distribuição fechada: nada pode ser alterado.</div>}

      {editar && (
        <div className="naoimprime flex flex-wrap items-start gap-2 mb-6">
          {mexer && (<>
            {botao("sugerir", "Sugerir equipes", "btn-primary px-4 py-2 text-sm")}
            {botao("sortear", "Sortear casas", "btn-primary px-4 py-2 text-sm")}
            {botao("criar", "Nova equipe")}
            {botao("fechar", "Fechar distribuição")}
            {d.equipes.length > 0 && (
              <details>
                <summary className="btn-link cursor-pointer text-sm px-2 py-2 inline-block">Desfazer todas as equipes</summary>
                {botao("desfazer", "Confirmar: apagar todas as equipes e casas", "text-sm font-medium text-[var(--signal)] px-2 py-2")}
              </details>)}
          </>)}
          {d.e.evang_fechada && pode(permissoes, "*") && botao("reabrir", "Reabrir distribuição")}
        </div>
      )}

      <div className="naoimprime card p-3 mb-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="flex-1 min-w-[14rem]">{!d.e.liberadas ? 'Fichas por tribo: aguardando a secretaria liberar (em Tribos, botão "QUADRANTE OK - Liberar Evangelização").'
          : d.anexos ? `${d.anexos} arquivo(s) de ficha preenchida. O zip traz uma pasta por tribo e "SEM TRIBO".` : "Nenhuma ficha preenchida foi anexada ainda (anexe na ficha, em Fichas)."}</span>
        {d.anexos > 0 && <a href={`/${slug}/evangelizacao/${edicao}/fichas`} className="qd-btn qd-btn-ghost">Baixar fichas por tribo (.zip)</a>}
      </div>

      <p className="naoimprime text-sm mb-6">
        <Link href={`/${slug}/evangelizacao/cidades`} className="underline">Cidades e vizinhança</Link>
        {d.desconhecidas.length > 0 && <span className="ml-2">{selo(`${d.desconhecidas.length} grafia(s) de cidade não reconhecida(s)`)}</span>}
      </p>
      {!d.cidades.length && <p className="card p-3 mb-4 text-sm text-[var(--signal)]">Cadastre as <Link className="underline" href={`/${slug}/evangelizacao/cidades`}>cidades</Link> antes de sugerir equipes.</p>}

      {!travada && d.desconhecidas.length > 0 && d.cidades.length > 0 && (
        <div className="naoimprime card p-4 mb-6">
          <h2 className="font-medium mb-3 text-[var(--ink)]">Cidades não reconhecidas</h2>
          <div className="space-y-2">
            {d.desconhecidas.map((t) => (
              <form key={t} action={acaoCidade.bind(null, slug)} className="flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="acao" value="apelido" /><input type="hidden" name="texto" value={t} /><input type="hidden" name="volta" value={edicao} />
                “{t}” é
                <select name="cidade" required aria-label={`Cidade para ${t}`} className="input w-56"><option value="">—</option>{d.cidades.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
                <button className="btn-link px-3">Associar</button>
              </form>))}
          </div>
        </div>
      )}

      <div className="card p-4 mb-6 text-sm">
        <p><strong>{d.equipes.length}</strong> equipe(s) · <strong>{distribuidas}</strong> casa(s) distribuída(s) · <strong>{soltas.length}</strong> pendente(s) · {d.servos.length} servos</p>
        {porCidade.length > 0 && <p className="text-xs text-[var(--ink-soft)]/70 mt-2">Casas por cidade: {porCidade.map(([c, n]) => `${c} (${n})`).join(" · ")}</p>}
      </div>

      {!d.servos.length && <p className="text-sm text-[var(--ink-soft)]/60 mb-6">Nenhum servo no setor {SETOR}.</p>}
      {semEquipe.length > 0 && (
        <div className="naoimprime card p-4 mb-6">
          <h2 className="font-medium mb-3 text-[var(--ink)]">Servos de Evangelização sem equipe ({semEquipe.length})</h2>
          <ul className="space-y-2">{semEquipe.map(servo)}</ul>
        </div>
      )}
      {d.equipes.length === 0 && <p className="text-sm text-[var(--ink-soft)]/60 mb-6">Nenhuma equipe ainda. Use “Sugerir equipes”.</p>}

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {d.equipes.map((q) => (
          <div key={q.id} className="table-shell">
            <div className="qd-card-head flex items-center justify-between gap-2">
              <span>
                {q.nome} {q.manual && selo("manual", false)}{" "}
                <span className="text-xs font-normal text-[var(--ink-soft)]/70">{q.carros} carro(s) · cota {q.cota} casa(s) · {q.casas.length} sorteada(s)</span>
              </span>
              {!travada && botao("apagar", "Apagar equipe", "text-xs text-[var(--signal)]", q.id)}
            </div>
            {(q.avisos.length > 0 || (q.limite > 0 && q.casas.length > q.limite)) && (
              <div className="px-4 py-2 flex flex-wrap gap-2 border-b border-[var(--line)]">
                {q.avisos.map((a) => <span key={a}>{selo(a)}</span>)}
                {q.limite > 0 && q.casas.length > q.limite && selo("Acima da cota de carros")}
              </div>
            )}
            <div className="px-4 py-2 border-b border-[var(--line)]">
              <p className="text-xs font-medium text-[var(--ink-soft)]/70 mb-1">Membros</p>
              <ul className="space-y-1">{q.membros.map(servo)}</ul>
            </div>
            <ul className="text-sm">
              {q.casas.map((c) => (
                <li key={c.id} className="px-4 py-2 border-t border-[var(--line)] first:border-t-0 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    #{c.numero} {c.nome}{" "}
                    <span className="block text-xs text-[var(--ink-soft)]/60">{[c.endereco, c.bairro, c.cidade, c.telefone].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {c.situacao === "IMPEDIDA" && selo("Cidade de um membro da equipe!")}
                    {c.situacao === "CIDADE_DESCONHECIDA" && selo("Cidade não reconhecida")}
                    {!c.pago && selo("pagamento pendente", false)}
                    {c.fixada && selo("fixada", false)}
                    {mover("casa", c.id, c.equipe_id)}
                  </span>
                </li>))}
              {q.casas.length === 0 && <li className="px-4 py-2 text-[var(--ink-soft)]/40 text-xs">Sem casas</li>}
            </ul>
          </div>))}
      </div>

      <div className="naoimprime card p-4">
        <h2 className="font-medium mb-3 text-[var(--ink)]">Pendências ({soltas.length})</h2>
        {soltas.length === 0 ? <p className="text-sm text-[var(--ink-soft)]/60">Nenhuma ficha pendente.</p> : (
          <ul className="space-y-2">
            {soltas.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 text-sm">
                <span>#{f.numero} {f.nome}</span>
                <span className="text-xs text-[var(--ink-soft)]/60">{f.cidade ?? "sem cidade"}</span>
                {f.cid == null && selo("Cidade não reconhecida")}
                {!f.pago && selo("pagamento pendente", false)}
                {mover("casa", f.id, null)}
              </li>))}
          </ul>)}
      </div>
    </div>
  );
}
