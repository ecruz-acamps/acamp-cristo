import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao } from "../acoes";
import { NUCLEO_PEQUENO_ATE, nucleosPequenos } from "@/lib/sorteio.mjs";

export default async function Tribos({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string; sobrou?: string }>;
}) {
  const { slug, id } = await params;
  const { erro, sobrou } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.fichas_evang_liberadas_em as liberadas, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e,
      tribos: await tx`select id, nome, cor from app.tribo order by nome`,
      pessoas: await tx`select f.id::text, f.nome_completo as nome, p.tribo_id, p.peso::float8 as peso, p.altura::float8 as altura,
        f.dados->>'sexo' as sexo, extract(year from age(f.data_nascimento))::int as idade,
        p.nucleo_id::text as nucleo, n.nome as nucleo_nome from app.participacao p
        join app.pre_ficha f on f.id = p.pre_ficha_id left join app.nucleo n on n.id = p.nucleo_id where p.edicao_id = ${id} order by f.nome_completo`,
      // vazio para quem não tem acesso ao quadrante
      lideres: await tx`select s.id, ps.nome, l.tribo_id from app.servo s join app.setor x on x.id = s.setor_id
        join app.pessoa ps on ps.id = s.pessoa_id left join app.tribo_lider l on l.servo_id = s.id
        where s.edicao_id = ${id} and s.status = 'ATIVO' and x.nome = 'LÍDERES' order by ps.nome`,
      separacoes: await tx`select id, ficha_a::text as a, ficha_b::text as b, servo_id from app.separacao where edicao_id = ${id}`,
    };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "prefichas.editar") && !d.e.encerrada_em;
  const enviar = acao.bind(null, slug, id);
  const nome = (ficha: string) => d.pessoas.find((p) => p.id === ficha)?.nome ?? "?";
  const lider = (servo: string) => d.lideres.find((l) => l.id === servo);
  const furadas = d.separacoes.filter((s) => {
    const t = d.pessoas.find((p) => p.id === s.a)?.tribo_id;
    return t && t === (s.b ? d.pessoas.find((p) => p.id === s.b)?.tribo_id : lider(s.servo_id)?.tribo_id);
  });
  const texto = (s: (typeof d.separacoes)[number]) => `${nome(s.a)} e ${s.b ? nome(s.b) : `o(a) líder ${lider(s.servo_id)?.nome ?? "(sem acesso ao quadrante)"}`}`;
  const semTribo = d.pessoas.filter((p) => !p.tribo_id);
  const pequenos = nucleosPequenos(d.pessoas as never);
  const colegas = (p: (typeof d.pessoas)[number], tribo: string) => (pequenos.has(p.nucleo)
    ? d.pessoas.filter((x) => x.tribo_id === tribo && x.nucleo === p.nucleo && x.id !== p.id) : []);
  const juntos = d.pessoas.filter((p) => p.tribo_id && colegas(p, p.tribo_id).length);
  const media = (v: (number | null)[]) => { const n = v.filter((x): x is number => x != null); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0; };
  const sexo = (x: string | null) => x?.trim().charAt(0).toUpperCase() ?? "";
  const Mover = ({ ficha, atual }: { ficha: string; atual: string | null }) => (
    <form action={enviar} className="flex shrink-0 items-center gap-1"><input type="hidden" name="acao" value="mover" /><input type="hidden" name="ficha" value={ficha} />
      <select name="tribo" required defaultValue="" aria-label="Mover para" className="input !w-32 !py-1 text-xs">
        <option value="" disabled>{atual ? "Mover para…" : "Tribo…"}</option>
        {d.tribos.filter((t) => t.id !== atual).map((t) => <option key={t.id} value={t.id}>{t.nome}{colegas(d.pessoas.find((p) => p.id === ficha)!, t.id).length ? " (mesmo núcleo pequeno)" : ""}</option>)}
        {atual && <option value="nenhuma">Sem tribo</option>}
      </select>
      <button className="btn-link cursor-pointer text-xs">OK</button></form>);
  return (<div data-tela>
    <div className="mb-6"><div className="float-right"><a href={`/${slug}/tribos/${id}/exportar`} className="qd-btn qd-btn-ghost text-sm">Exportar tribos (Excel)</a></div><h1 className="page-title">Divisão de Tribos</h1><p className="page-sub">{d.e.numero}º {d.e.rotulo}{d.e.encerrada_em && " (encerrada)"}</p></div>
    {editar && (<div className="card p-3 mb-4 flex flex-wrap items-center gap-3 text-sm">
      <span className="flex-1 min-w-[14rem]">{d.e.liberadas ? "Fichas preenchidas liberadas para a Evangelização." : "Quando o quadrante estiver certo, libere as fichas preenchidas para a Evangelização baixar por tribo."}</span>
      <form action={enviar}><input type="hidden" name="acao" value={d.e.liberadas ? "recolher" : "liberar"} />
        <button className={d.e.liberadas ? "btn-link text-sm" : "btn-primary px-4 py-2 text-sm"}>{d.e.liberadas ? "Recolher liberação" : "QUADRANTE OK - Liberar Evangelização"}</button></form>
    </div>)}
    {(erro || sobrou || furadas.length > 0) && (
      <div role="alert" className="mb-6 space-y-1 rounded-lg border border-signal/40 bg-signal/10 p-4 text-sm text-ink">
        {erro && <p>Não foi possível aplicar. Confira se as travas permitem essa tribo.</p>}
        {sobrou && <p>{Number(sobrou)} pessoa(s) ficaram sem tribo porque as travas não deixaram lugar. Ajuste à mão.</p>}
        {furadas.map((s) => <p key={s.id}>⚠ {texto(s)} estão na mesma tribo. Troque um deles.</p>)}
      </div>
    )}
    {juntos.length > 0 && (
      <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">Recomendação: {juntos.length} fichas de núcleos pequenos dividem a tribo com alguém do mesmo núcleo</p>
        <p className="mt-1">Núcleo pequeno é o que tem até {NUCLEO_PEQUENO_ATE} fichas na edição. Não é proibido, mas o recomendado é que fiquem em tribos diferentes. Quem está junto aparece em amarelo.</p>
      </div>
    )}
    {editar && (
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {semTribo.length > 0 && (<form action={enviar}><input type="hidden" name="acao" value="sortear" /><button className="btn-primary cursor-pointer px-4 py-2">Sortear {semTribo.length} sem tribo</button></form>)}
        {semTribo.length < d.pessoas.length && (<form action={enviar} className="flex items-center gap-2 text-xs text-[#697089]"><input type="hidden" name="acao" value="limpar" />
          <label className="flex items-center gap-1.5"><input type="checkbox" name="confirmo" required /> Confirmo</label>
          <button className="btn-danger-link cursor-pointer text-sm">Remover todos das tribos</button></form>)}
      </div>
    )}
    <div className="card mb-6 p-4">
      <h2 className="mb-3 font-medium text-ink">Fichas sem tribo ({semTribo.length})</h2>
      <div className="flex flex-wrap gap-2">
        {semTribo.map((p) => <div key={p.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm">{p.nome}{editar && <Mover ficha={p.id} atual={null} />}</div>)}
        {!semTribo.length && <p className="text-sm text-ink-soft/60">Todas as fichas estão alocadas.</p>}
      </div>
    </div>
    <div className="grid gap-6 md:grid-cols-2">
      {d.tribos.map((t) => {
        const m = d.pessoas.filter((p) => p.tribo_id === t.id);
        const livres = d.lideres.filter((l) => !l.tribo_id);
        return (
          <div key={t.id} className="table-shell">
            <div className="qd-card-head flex items-center justify-between">
              <span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full shadow-sm ring-2 ring-white" style={{ background: t.cor }} aria-hidden />TRIBO {String(t.nome).toUpperCase()}</span>
              <span className="rounded-full bg-[#eef1f8] px-2.5 py-0.5 font-mono text-xs font-medium text-ink">{m.length} fichas</span>
            </div>
            <div className="flex flex-wrap gap-3 border-b border-line px-4 py-2 text-xs text-ink-soft/70">
              <span>H: {m.filter((p) => sexo(p.sexo) === "M").length}</span><span>M: {m.filter((p) => sexo(p.sexo) === "F").length}</span>
              <span>Idade média: {media(m.map((p) => p.idade)).toFixed(0)} anos</span><span>Peso médio: {media(m.map((p) => p.peso)).toFixed(0)} kg</span>
              <span>Altura média: {media(m.map((p) => p.altura)).toFixed(2).replace(".", ",")} m</span>
            </div>
            <div className="border-b border-line px-4 py-2">
              <p className="mb-1 text-xs font-medium text-ink-soft/70">Líderes</p>
              <div className="mb-2 flex flex-wrap gap-2">
                {d.lideres.filter((l) => l.tribo_id === t.id).map((l) => (
                  <span key={l.id} className="rounded-full border border-sky/30 bg-sky/10 px-2 py-1 text-xs text-ink">{l.nome}
                    {editar && (<form action={enviar} className="ml-1 inline"><input type="hidden" name="acao" value="tirarlider" /><input type="hidden" name="servo" value={l.id} /><button aria-label={`Tirar ${l.nome}`} className="cursor-pointer text-signal">×</button></form>)}</span>))}
              </div>
              {editar && (<form action={enviar} className="flex gap-2"><input type="hidden" name="acao" value="lider" /><input type="hidden" name="tribo" value={t.id} />
                <select name="servo" required aria-label="Novo líder" className="input !py-1 text-xs"><option value="">{livres.length ? "Adicionar líder…" : "Nenhum servo livre no setor LÍDERES"}</option>{livres.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>
                <button aria-label="Adicionar" className="btn-primary cursor-pointer px-3">+</button></form>)}
            </div>
            <ul className="text-sm">
              {m.map((p) => (<li key={p.id} className={`flex items-center justify-between gap-3 border-t border-line px-4 py-2 first:border-t-0 ${colegas(p, t.id).length ? "bg-amber-50" : ""}`}>
                <span>{p.nome}<span className="ml-2 font-mono text-xs text-ink-soft/60">{sexo(p.sexo)}</span>
                {colegas(p, t.id).length > 0 && <span className="block text-xs text-amber-800">Recomendado separar: mesmo núcleo pequeno ({p.nucleo_nome}) que {colegas(p, t.id).map((x) => x.nome).join(", ")}</span>}</span>{editar && <Mover ficha={p.id} atual={t.id} />}</li>))}
              {!m.length && <li className="px-4 py-2 text-xs text-ink-soft/40">Vazia</li>}
            </ul>
          </div>
        );
      })}
    </div>
    <div className="card mt-6 p-4">
      <h2 className="mb-3 font-medium text-ink">Travas de separação</h2>
      {editar && (
        <form action={enviar} className="flex flex-wrap items-center gap-2 text-sm"><input type="hidden" name="acao" value="separar" />
          <select name="ficha" required aria-label="Campista" className="input !w-56"><option value="">Campista</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select> não pode ficar com
          <select name="alvo" required aria-label="Quem" className="input !w-56"><option value="">Selecione</option>
            <optgroup label="Campistas">{d.pessoas.map((p) => <option key={p.id} value={`ficha:${p.id}`}>{p.nome}</option>)}</optgroup>
            <optgroup label="Líderes">{d.lideres.map((l) => <option key={l.id} value={`lider:${l.id}`}>{l.nome}</option>)}</optgroup></select>
          <button className="qd-btn qd-btn-ghost cursor-pointer">Criar trava</button></form>
      )}
      <ul className="mt-2 space-y-1 text-sm">{d.separacoes.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-2">{texto(s)}{editar && (<form action={enviar}>
        <input type="hidden" name="acao" value="desfazer" /><input type="hidden" name="id" value={s.id} /><button className="btn-danger-link cursor-pointer text-xs">Remover</button></form>)}</li>)}</ul>
    </div>
  </div>);
}
