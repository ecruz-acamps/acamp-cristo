"use client";
import { Fragment, useState } from "react";

export type Linha = { id: string; valores: (string | number | null)[]; textos: string[]; no: React.ReactNode };
const sem = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const comparar = (a: string | number | null, b: string | number | null) => (a == null ? 1 : b == null ? -1
  : typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR", { numeric: true }));

/** Tabela com filtro por coluna, como o filtro automático do Excel: classificar, pesquisar e marcar valores. */
export function TabelaFiltravel({ colunas, linhas }: { colunas: string[]; linhas: Linha[] }) {
  const [fora, setFora] = useState<Record<number, string[]>>({});
  const [ordem, setOrdem] = useState<{ c: number; d: 1 | -1 } | null>(null);
  const [aberta, setAberta] = useState<{ c: number; x: number; y: number } | null>(null);
  const [busca, setBusca] = useState("");
  const passa = (l: Linha, menos?: number) => Object.entries(fora).every(([c, v]) => Number(c) === menos || !v.includes(l.textos[Number(c)]));
  const vistas = linhas.filter((l) => passa(l));
  if (ordem) vistas.sort((a, b) => ordem.d * comparar(a.valores[ordem.c], b.valores[ordem.c]));
  const valores = aberta ? [...new Set(linhas.filter((l) => passa(l, aberta.c)).map((l) => l.textos[aberta.c]))]
    .sort((a, b) => comparar(a, b)).filter((v) => sem(v).includes(sem(busca))) : [];
  const marcados = aberta ? fora[aberta.c] ?? [] : [];
  const gravar = (c: number, v: string[]) => setFora(({ [c]: _, ...resto }) => (v.length ? { ...resto, [c]: v } : resto));
  const filtradas = Object.keys(fora).map((c) => colunas[Number(c)]);
  return (<>
    {(filtradas.length > 0 || ordem) && <p className="mb-2 text-xs">{filtradas.length > 0 && <>Filtro por coluna: <strong>{filtradas.join(", ")}</strong> · {vistas.length} linha(s). </>}
      {ordem && <>Classificada por <strong>{colunas[ordem.c]}</strong>. </>}<button type="button" className="btn-link" onClick={() => { setFora({}); setOrdem(null); }}>Limpar filtros das colunas</button></p>}
    <div className="card overflow-hidden mb-6"><div className="overflow-x-auto"><table className="w-full text-sm">
      <thead className="qd-thead"><tr>{colunas.map((t, c) => (<th key={t} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide whitespace-nowrap">
        <button type="button" className="cursor-pointer uppercase" aria-label={`Filtrar ${t}`} onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect(); setBusca("");
          setAberta(aberta?.c === c ? null : { c, x: Math.max(8, Math.min(r.left, window.innerWidth - 276)), y: Math.min(r.bottom + 4, window.innerHeight - 340) });
        }}>{t} <span aria-hidden>{fora[c] ? "▼" : "▽"}{ordem?.c === c ? (ordem.d === 1 ? "↑" : "↓") : ""}</span></button></th>))}</tr></thead>
      <tbody className="divide-y divide-[var(--line)]">{vistas.slice(0, 500).map((l) => <Fragment key={l.id}>{l.no}</Fragment>)}</tbody>
    </table></div></div>
    {vistas.length > 500 && <p className="text-sm text-[var(--ink-soft)]/60">Mostrando 500 de {vistas.length}. Use os filtros.</p>}
    {aberta && (<>
      <div className="fixed inset-0 z-40" onClick={() => setAberta(null)} />
      <div role="dialog" aria-label={`Filtro de ${colunas[aberta.c]}`} className="card fixed z-50 w-64 p-3 text-sm space-y-2" style={{ left: aberta.x, top: aberta.y }}>
        <div className="flex gap-3"><button type="button" className="btn-link" onClick={() => setOrdem({ c: aberta.c, d: 1 })}>Crescente ↑</button>
          <button type="button" className="btn-link" onClick={() => setOrdem({ c: aberta.c, d: -1 })}>Decrescente ↓</button></div>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar" aria-label="Pesquisar valores" className="input" />
        <div className="flex gap-3 text-xs"><button type="button" className="btn-link" onClick={() => gravar(aberta.c, marcados.filter((v) => !valores.includes(v)))}>Marcar todos</button>
          <button type="button" className="btn-link" onClick={() => gravar(aberta.c, [...new Set([...marcados, ...valores])])}>Desmarcar todos</button></div>
        <ul className="max-h-48 overflow-auto">{valores.slice(0, 400).map((v) => (<li key={v}><label className="flex items-center gap-2"><input type="checkbox" checked={!marcados.includes(v)}
          onChange={(e) => gravar(aberta.c, e.target.checked ? marcados.filter((x) => x !== v) : [...marcados, v])} /> {v || "(vazio)"}</label></li>))}</ul>
        <button type="button" className="btn-primary px-3 py-1" onClick={() => setAberta(null)}>OK</button>
      </div></>)}
  </>);
}
