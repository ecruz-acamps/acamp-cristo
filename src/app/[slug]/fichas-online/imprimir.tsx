"use client";
export function Imprimir({ texto = "Imprimir", classe }: { texto?: string; classe?: string }) {
  return <button type="button" className={classe} onClick={() => window.print()}>{texto}</button>;
}
