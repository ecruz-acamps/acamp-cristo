"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { incluirDeReferencia, inline, mover } from "../acoes";

const PESSOA = "application/x-quadrante-pessoa", SERVO = "application/x-quadrante-servo";
type Resposta = { error?: string; aviso?: string };

export function Arrastavel({ id, ativo, children, ...props }: { id: string; ativo: boolean; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...props} draggable={ativo} onDragStart={(e) => { e.dataTransfer.setData(SERVO, id); e.dataTransfer.effectAllowed = "move"; }}>{children}</div>;
}

/** Área de um setor que aceita soltar um servo (mover) ou um nome da edição de referência (incluir). */
export function Destino({ slug, edicao, setor, ativo, children }: { slug: string; edicao: string; setor: string; ativo: boolean; children: React.ReactNode }) {
  const [sobre, setSobre] = useState(false);
  const [msg, setMsg] = useState<Resposta>({});
  const [, iniciar] = useTransition();
  if (!ativo) return <>{children}</>;
  const aceita = (e: React.DragEvent) => e.dataTransfer.types.includes(SERVO) || e.dataTransfer.types.includes(PESSOA);
  return (
    <div onDragOver={(e) => { if (aceita(e)) { e.preventDefault(); setSobre(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre(false); }}
      onDrop={(e) => {
        e.preventDefault(); setSobre(false);
        const servo = e.dataTransfer.getData(SERVO), pessoa = e.dataTransfer.getData(PESSOA);
        iniciar(async () => setMsg(servo ? await mover(slug, edicao, servo, setor) : pessoa ? await incluirDeReferencia(slug, edicao, pessoa, setor) : {}));
      }}
      className={sobre ? "rounded-2xl ring-2 ring-sky" : ""}>
      {children}
      <Aviso msg={msg} fechar={() => setMsg({})} />
    </div>
  );
}

function Aviso({ msg, fechar }: { msg: Resposta; fechar: () => void }) {
  const texto = msg.error ?? msg.aviso;
  if (!texto) return null;
  return (
    <div role="status" className={`fixed bottom-4 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-lg border bg-white px-4 py-2 text-sm shadow-lg ${msg.error ? "border-signal text-signal" : "border-sky text-ink"}`}>
      {texto}<button type="button" onClick={fechar} aria-label="Fechar aviso" className="ml-3 cursor-pointer opacity-60">×</button>
    </div>
  );
}

export function Setas({ slug, edicao, servo, nome, sobe, desce }: { slug: string; edicao: string; servo: string; nome: string; sobe: boolean; desce: boolean }) {
  const [pendente, iniciar] = useTransition();
  const botao = "flex h-4 w-5 cursor-pointer items-center justify-center rounded text-[0.6rem] leading-none text-[#8a92a8] hover:bg-[#eef0f5] hover:text-ink disabled:cursor-default disabled:opacity-25";
  const ir = (d: string) => iniciar(async () => { await inline(slug, edicao, servo, "ordem", d); });
  return (
    <span className="flex shrink-0 flex-col">
      <button type="button" className={botao} disabled={!sobe || pendente} onClick={() => ir("subir")} aria-label={`Subir ${nome}`} title="Subir na ordem do setor">▲</button>
      <button type="button" className={botao} disabled={!desce || pendente} onClick={() => ir("descer")} aria-label={`Descer ${nome}`} title="Descer na ordem do setor">▼</button>
    </span>
  );
}

export function Foto({ slug, pessoa, nome, tem }: { slug: string; pessoa: string; nome: string; tem: boolean }) {
  const [aberta, setAberta] = useState(false);
  const p = nome.trim().split(/\s+/);
  if (!tem) return <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eef1f8] text-sm font-semibold text-ink">{((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase()}</span>;
  const src = `/${slug}/pessoas/${pessoa}/foto`;
  return (<>
    <button type="button" onClick={() => setAberta(true)} title={`Ver a foto de ${nome}`} className="shrink-0 cursor-pointer rounded-full">
      <img src={src} alt={`Foto de ${nome}`} loading="lazy" className="h-10 w-10 rounded-full object-cover ring-1 ring-black/10" /></button>
    {aberta && (
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onClick={() => setAberta(false)}>
        <figure className="text-center"><img src={src} alt={`Foto de ${nome}`} className="mx-auto max-h-[70vh] w-72 rounded-2xl object-contain" /><figcaption className="mt-3 text-sm text-white">{nome}</figcaption></figure>
      </div>)}
  </>);
}

const titulo = (t: string) => t.toLocaleLowerCase("pt-BR").replace(/(^|\s)(\S)/g, (_, e: string, c: string) => e + c.toLocaleUpperCase("pt-BR"));

export function Chamar({ nome, missao, setor }: { nome: string; missao: string; setor: string }) {
  const [aberto, setAberto] = useState(false);
  const [copiada, setCopiada] = useState<number | null>(null);
  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberto]);
  const mensagens = [`Olá,\nTudo bem?\nFalo com ${nome}?`, `Jesus te chama para servir no ${missao}, você aceita este chamado?`, `Louvado seja Deus, pelo seu SIM!\nSeu setor é ${titulo(setor)}.`];
  return (<>
    <button type="button" onClick={() => setAberto(true)} className="cursor-pointer rounded-md border border-[#e3e6ee] px-2 py-1 text-xs font-medium text-ink hover:bg-[#eef1f8]">Chamar</button>
    {aberto && (
      <div role="dialog" aria-modal="true" aria-label={`Chamado de ${nome}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAberto(false)}>
        <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-5 text-left shadow-xl" onClick={(e) => e.stopPropagation()}>
          <h2 className="mb-3 text-base font-semibold text-ink">Chamar {nome}</h2>
          <div className="space-y-3">{mensagens.map((m, i) => (
            <div key={i} className="rounded-md border border-[#e3e6ee] p-3">
              <p className="mb-1 text-[0.7rem] uppercase tracking-wider text-[#8a92a8]">{i + 1}ª mensagem{i === 2 ? " (depois do SIM)" : ""}</p>
              <p className="whitespace-pre-line text-sm text-ink">{m}</p>
              <button type="button" className="mt-2 cursor-pointer text-xs font-medium text-sky hover:underline"
                onClick={async () => { try { await navigator.clipboard.writeText(m); setCopiada(i); } catch { /* sem HTTPS: selecione e copie */ } }}>{copiada === i ? "Copiada!" : "Copiar"}</button>
            </div>))}</div>
          <div className="mt-4 text-right"><button type="button" onClick={() => setAberto(false)} className="cursor-pointer rounded-md px-3 py-1.5 text-sm hover:bg-[#eef1f8]">Fechar</button></div>
        </div>
      </div>)}
  </>);
}

export type Referencia = { id: string; pessoa_id: string; nome: string; setor_id: string; setor: string; funcao: string; status: string; motivo: string | null };

export function PainelReferencia({ edicoes, atual, servos, presentes, slug, edicao, incluir }: {
  incluir: boolean; edicoes: { id: string; nome: string }[]; atual: string; servos: Referencia[]; presentes: string[]; slug: string; edicao: string;
}) {
  const router = useRouter(), caminho = usePathname();
  const [busca, setBusca] = useState(""), [setor, setSetor] = useState(""), [status, setStatus] = useState("");
  const [msg, setMsg] = useState<Resposta>({});
  const [pendente, iniciar] = useTransition();
  const ja = new Set(presentes);
  const lista = servos.filter((s) => (!setor || s.setor === setor) && (!status || s.status === status) && s.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  return (
    <aside aria-label="Edição de referência" className="qd-surface flex max-h-[80vh] flex-col overflow-hidden xl:sticky xl:top-4">
      <div className="flex items-center justify-between bg-ink px-4 py-2 text-sm text-white"><span className="font-medium">Edição de referência</span>
        <button type="button" className="cursor-pointer text-xs hover:underline" onClick={() => router.push(caminho)}>Fechar ×</button></div>
      <div className="space-y-2 border-b border-[#eef0f5] p-3">
        <select value={atual} aria-label="Missão de referência" className="qd-field" onChange={(e) => router.push(`${caminho}?ref=${e.target.value}`)}>
          {edicoes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome" className="qd-field" />
        <div className="flex gap-2">
          <select value={setor} onChange={(e) => setSetor(e.target.value)} aria-label="Setor" className="qd-field min-w-0 flex-1">
            <option value="">Todos os setores</option>{[...new Set(servos.map((s) => s.setor))].map((s) => <option key={s}>{s}</option>)}</select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação" className="qd-field min-w-0 flex-1">
            <option value="">Todos</option><option value="ATIVO">Ativos</option><option value="DESISTIU">Desistiram</option><option value="RECUSOU">Recusaram</option></select>
        </div>
        {incluir && <p className="text-xs text-[#8a92a8]">Arraste um nome para um setor do quadrante, ou use “+”.</p>}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-[#eef0f5] overflow-y-auto">
        {lista.map((s) => {
          const dentro = ja.has(s.pessoa_id);
          return (
            <li key={s.id} draggable={incluir && !dentro} onDragStart={(e) => { e.dataTransfer.setData(PESSOA, s.pessoa_id); e.dataTransfer.effectAllowed = "copy"; }}
              className={`flex items-center gap-2 px-4 py-1.5 text-sm ${dentro ? "opacity-45" : incluir ? "cursor-grab hover:bg-[#fafbfd]" : ""}`}>
              <div className="min-w-0 flex-1"><div className="truncate">{s.nome}</div>
                <div className="text-[0.7rem] text-[#8a92a8]">{s.setor}{s.funcao !== "INTEGRANTE" && ` · ${s.funcao.toLowerCase()}`}
                  {s.status !== "ATIVO" && <span className="text-signal"> · {s.status === "DESISTIU" ? "desistiu" : "recusou"}{s.motivo ? `: ${s.motivo}` : ""}</span>}{dentro && " · já no quadrante"}</div></div>
              {incluir && !dentro && <button type="button" disabled={pendente} aria-label={`Adicionar ${s.nome} em ${s.setor}`} title={`Adicionar em ${s.setor}`}
                onClick={() => iniciar(async () => setMsg(await incluirDeReferencia(slug, edicao, s.pessoa_id, s.setor_id)))}
                className="h-6 w-6 shrink-0 cursor-pointer rounded border border-sky leading-none text-sky hover:bg-[#eef1f8]">+</button>}
            </li>);
        })}
        {!lista.length && <li className="p-4 text-sm text-[#8a92a8]">Nenhum servo encontrado.</li>}
      </ul>
      <Aviso msg={msg} fechar={() => setMsg({})} />
    </aside>
  );
}
