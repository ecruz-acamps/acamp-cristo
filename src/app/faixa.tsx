// Faixa com as cores do anel do brasão (as cores das tribos), na ordem em que aparecem nele.
const CORES = ["#765810", "#034CAB", "#000000", "#FE0113", "#6EAB06", "#F4E031", "#9C4E9A", "#FF7D01"];

export function Faixa() {
  return <div className="faixa" aria-hidden>{CORES.map((c) => <span key={c} style={{ background: c }} />)}</div>;
}
