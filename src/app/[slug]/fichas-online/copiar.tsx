"use client";
import { useState } from "react";

/** Copiar a mensagem do cartão ou abri-la no WhatsApp. */
export function CopiarCartao({ texto }: { texto: string }) {
  const [estado, setEstado] = useState("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado("✓ Copiado");
    } catch {
      // sem HTTPS o navegador não libera a área de transferência
      const area = document.createElement("textarea");
      area.value = texto;
      document.body.appendChild(area);
      area.select();
      setEstado(document.execCommand("copy") ? "✓ Copiado" : "Não deu para copiar");
      area.remove();
    }
    setTimeout(() => setEstado(""), 2500);
  }
  return (
    <span className="naoimprime flex flex-wrap gap-3 text-xs">
      <button type="button" onClick={copiar} className="btn-link">{estado || "Copiar mensagem"}</button>
      <a className="btn-link" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
    </span>
  );
}
