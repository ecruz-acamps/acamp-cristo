"use client";
import { useActionState } from "react";
import { gerarLink } from "./acoes";

export function LinkAcesso({ slug, id }: { slug: string; id: string }) {
  const [caminho, acao, ocupado] = useActionState<string>(gerarLink.bind(null, slug, id), "");
  return (
    <form className="col" action={acao}>
      <button disabled={ocupado}>Gerar novo link de acompanhamento</button>
      <small>O link anterior deixa de funcionar. Envie somente à própria pessoa (ou ao responsável, se menor).</small>
      {caminho && <input readOnly value={window.location.origin + caminho} onFocus={(e) => e.target.select()} />}
    </form>
  );
}
