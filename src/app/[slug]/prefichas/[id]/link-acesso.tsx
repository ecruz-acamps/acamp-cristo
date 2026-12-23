"use client";
import { useActionState } from "react";
import { gerarLink } from "./acoes";

export function LinkAcesso({ slug, id }: { slug: string; id: string }) {
  const [caminho, acao, ocupado] = useActionState<string>(gerarLink.bind(null, slug, id), "");
  return (
    <form className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-3" action={acao}>
      <button className="btn-link text-sm" disabled={ocupado}>Gerar novo link de acompanhamento</button>
      <small className="text-xs text-[var(--ink-soft)]/70">O link anterior deixa de funcionar. Envie somente à própria pessoa (ou ao responsável, se menor).</small>
      {caminho && <input className="input" aria-label="Link de acompanhamento" readOnly value={window.location.origin + caminho} onFocus={(e) => e.target.select()} />}
    </form>
  );
}
