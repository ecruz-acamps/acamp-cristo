"use client";
import { useActionState } from "react";
import { chamar, type Chamada } from "../acoes";

export function ChamarEvangelizacao({ slug, edicao, origens }: { slug: string; edicao: string; origens: { id: string; nome: string; total: number }[] }) {
  const [r, acao, chamando] = useActionState<Chamada, FormData>(chamar.bind(null, slug, edicao), {});
  return (
    <details className="card mb-4 p-4 text-sm">
      <summary className="cursor-pointer font-medium text-ink">Chamar Evangelização</summary>
      <p className="mt-2 text-ink-soft/70">Escolha de qual edição puxar os neocampistas. Todos entram como servos no setor Evangelização desta.</p>
      {origens.length ? (
        <form action={acao} className="mt-2 flex flex-wrap gap-2">
          <select name="origem" required defaultValue="" aria-label="Edição" className="input !w-72"><option value="" disabled>Escolha a edição</option>
            {origens.map((o) => <option key={o.id} value={o.id}>{o.nome} ({o.total} neocampistas)</option>)}</select>
          <button className="btn-primary px-4 py-2" disabled={chamando}>{chamando ? "Chamando…" : "Chamar"}</button>
        </form>) : <p className="mt-2">Nenhuma outra edição com neocampistas.</p>}
      {r.erro && <p role="alert" className="mt-2 text-signal">{r.erro}</p>}
      {r.resumo && <p role="status" className="mt-2 font-medium">{r.resumo}</p>}
      {!!r.barrados?.length && <ul className="mt-1 list-disc pl-5 text-signal">{r.barrados.map((b) => <li key={b}>{b}</li>)}</ul>}
    </details>
  );
}
