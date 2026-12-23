"use client";
import { useState, useTransition } from "react";
import { repescar } from "../../servos/acoes";

export function Voltar({ slug, edicao, servo, nome, setores, anterior }: {
  slug: string; edicao: string; servo: string; nome: string; anterior: string; setores?: { id: string; nome: string }[];
}) {
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const ir = (setor: string | null) => iniciar(async () => setErro((await repescar(slug, edicao, servo, setor)).error ?? ""));
  return (<div className="text-right">
    {setores
      ? <select aria-label={`Repescar ${nome}`} disabled={pendente} value="" className="input text-sm !w-auto" onChange={(e) => { if (e.target.value) ir(e.target.value); }}>
          <option value="">Repescar para…</option>{setores.map((s) => <option key={s.id} value={s.id}>{s.nome}{s.id === anterior ? " (setor anterior)" : ""}</option>)}</select>
      : <button type="button" disabled={pendente} className="btn-link" onClick={() => { if (window.confirm(`Voltar ${nome} para o quadrante?`)) ir(null); }}>Voltar ao quadrante</button>}
    {erro && <p role="alert" className="text-xs text-[var(--signal)]">{erro}</p>}
  </div>);
}
