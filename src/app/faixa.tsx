// Faixa com as cores das tribos, na ordem do anel.
const CORES = ["#765810", "#034CAB", "#000000", "#FE0113", "#6EAB06", "#F4E031", "#FF7D01", "#9C4E9A"];

export function Faixa({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`faixa flex h-1 shrink-0 ${className}`}>{CORES.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}</div>;
}
