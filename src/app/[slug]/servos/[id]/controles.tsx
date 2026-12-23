"use client";
import { useEffect, useState, useTransition } from "react";
import { inline } from "../acoes";
import { Icon, setorVisual } from "../../../icones";

type Onde = { slug: string; edicao: string; servo: string };
const chave = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const TOM_FUNCAO: Record<string, string> = { COORDENADOR: "qd-tone-coord", AUXILIAR: "qd-tone-aux", APOIO: "qd-tone-apoio", INTEGRANTE: "qd-tone-integ" };

/** Select que salva ao mudar; se o servidor recusar, volta ao valor anterior e mostra o motivo. */
export function Escolha({ onde, campo, valorInicial, opcoes, desativado }: {
  onde: Onde; campo: "funcao" | "cerco" | "pago"; valorInicial: string; opcoes: [string, string][]; desativado?: boolean;
}) {
  const [valor, setValor] = useState(valorInicial);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const tom = campo === "funcao" ? TOM_FUNCAO[valor] : campo === "pago" ? (valor === "sim" ? "qd-tone-sim" : "qd-tone-nao") : "qd-tone-neutro";
  return (<div>
    <select value={valor} disabled={pendente || desativado} aria-label={campo} className={`qd-select ${tom}`} onChange={(e) => {
      const novo = e.target.value, antes = valor;
      setValor(novo); setErro("");
      iniciar(async () => {
        const r = await inline(onde.slug, onde.edicao, onde.servo, campo, novo).catch(() => ({ error: "Não salvou. Verifique a conexão." }));
        if (r.error) { setValor(antes); setErro(r.error); }
      });
    }}>{opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    {erro && <p role="alert" className="mt-1 text-[0.7rem] leading-tight text-signal">{erro}</p>}
  </div>);
}

const BOTAO = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer";

export function Respostas({ onde, confirmado, nome, editar }: { onde: Onde; confirmado: boolean; nome: string; editar: boolean }) {
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const enviar = (campo: "resposta" | "retirar", valor: string, motivo?: string) => iniciar(async () => {
    setErro("");
    const r = await inline(onde.slug, onde.edicao, onde.servo, campo, valor, motivo);
    if (r.error) setErro(r.error);
  });
  const comMotivo = (valor: string, pergunta: string) => { const m = window.prompt(pergunta); if (m?.trim()) enviar("resposta", valor, m); };
  return (<>
    <button type="button" disabled={pendente} onClick={() => enviar("resposta", confirmado ? "AGUARDANDO" : "SIM")}
      className={`${BOTAO} ${confirmado ? "bg-success text-white" : "text-success hover:bg-[#e7f1ec]"}`}>{confirmado ? "✓ Disse sim" : "Disse sim"}</button>
    <button type="button" disabled={pendente} onClick={() => comMotivo("RECUSOU", `Por que ${nome} disse não?`)} className={`${BOTAO} text-amber hover:bg-[#f7ece0]`}>Disse não</button>
    <button type="button" disabled={pendente} onClick={() => comMotivo("DESISTIU", `Por que ${nome} desistiu?`)} className={`${BOTAO} text-signal hover:bg-[#f7e6e3]`}>Desistiu</button>
    {editar && <button type="button" disabled={pendente} onClick={() => { if (window.confirm(`Retirar ${nome} do quadrante?`)) enviar("retirar", ""); }} className={`${BOTAO} text-signal hover:bg-[#f7e6e3]`}>Excluir</button>}
    {erro && <p role="alert" className="w-full text-right text-[0.7rem] text-signal">{erro}</p>}
  </>);
}

export function SetorCard({ titulo, quantidade, iniciarAberto, acao, children }: {
  titulo: string; quantidade: number; iniciarAberto: boolean; acao: React.ReactNode; children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(iniciarAberto);
  const [busca, setBusca] = useState("");
  const [caixa, setCaixa] = useState<HTMLDivElement | null>(null);
  const visual = setorVisual(titulo);
  useEffect(() => {
    caixa?.querySelectorAll<HTMLElement>("[data-nome]").forEach((el) => { el.style.display = chave(el.dataset.nome!).includes(chave(busca)) ? "" : "none"; });
  }, [busca, caixa, children]);
  return (
    <div className="mb-4 qd-surface overflow-hidden">
      <div className="flex items-center gap-2 pr-3 sm:pr-4">
        <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="group flex flex-1 min-w-0 cursor-pointer items-center gap-3 px-3 py-3 sm:px-4 text-left">
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center text-[#8a92a8] transition-transform duration-200 group-hover:text-ink ${aberto ? "rotate-90" : ""}`}><Icon name="chevron" className="h-4 w-4" /></span>
          <span className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:flex ${visual.cor}`}><Icon name={visual.icone} className="h-[18px] w-[18px]" /></span>
          <span className="truncate text-[0.8125rem] font-semibold tracking-wide text-ink">{titulo}</span>
          <span className="shrink-0 rounded-full bg-[#eef1f8] px-2 py-0.5 font-mono text-xs font-medium text-ink">{quantidade}</span>
        </button>
        {quantidade > 5 && <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); if (e.target.value) setAberto(true); }}
          placeholder="Buscar neste setor…" aria-label={`Buscar servo no setor ${titulo}`} className="qd-field hidden !w-52 shrink-0 !py-1.5 text-sm sm:block" />}
        {acao}
      </div>
      <div className="qd-collapse" data-open={aberto}>
        <div inert={!aberto}><div ref={setCaixa} className="border-t border-[#eef0f5]">{children}</div></div>
      </div>
    </div>
  );
}

export function Adicionar({ setor, setorId, enviar, pessoas, variante }: {
  setor: string; setorId: string; enviar: (dados: FormData) => Promise<void>; pessoas: { id: string; nome: string }[]; variante?: "vazio";
}) {
  const [aberto, setAberto] = useState(false);
  return (<>
    <button type="button" onClick={() => setAberto(true)} className={`qd-btn cursor-pointer ${variante ? "qd-btn-ghost" : "qd-btn-soft"}`}>
      <Icon name="plus" className="h-3.5 w-3.5" /><span className={variante ? "" : "hidden sm:inline"}>Adicionar servo</span>
    </button>
    {aberto && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget) setAberto(false); }}>
        <form action={enviar} className="card w-full max-w-md space-y-3 p-5 text-left">
          <h2 className="font-display text-xl font-semibold text-ink">Adicionar servo · {setor}</h2>
          <input type="hidden" name="acao" value="incluir" /><input type="hidden" name="setor" value={setorId} />
          <label className="block text-xs font-medium text-ink">Pessoa já cadastrada
            <select name="pessoa" className="input mt-1"><option value="">— nova pessoa —</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className="block text-xs font-medium text-ink">Ou nome da nova pessoa<input name="nome" maxLength={200} className="input mt-1" /></label>
          <label className="block text-xs font-medium text-ink">Função
            <select name="funcao" defaultValue="INTEGRANTE" className="input mt-1">{Object.keys(TOM_FUNCAO).map((f) => <option key={f}>{f}</option>)}</select></label>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setAberto(false)} className="qd-btn qd-btn-ghost cursor-pointer">Cancelar</button>
            <button className="qd-btn qd-btn-cta cursor-pointer">Adicionar</button>
          </div>
        </form>
      </div>
    )}
  </>);
}
