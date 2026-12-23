"use client";
export function Imprimir({ texto = "Imprimir" }: { texto?: string }) {
  return <button type="button" onClick={() => window.print()}>{texto}</button>;
}
