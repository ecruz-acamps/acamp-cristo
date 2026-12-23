"use client";
import { useState } from "react";

/** Reduz para até 512 px e converte para PNG no navegador, antes de enviar. */
export function LogoCampo() {
  const [pronto, setPronto] = useState(false);
  async function converter(e: React.ChangeEvent<HTMLInputElement>) {
    const campo = e.target, original = campo.files?.[0];
    setPronto(false);
    if (!original) return;
    try {
      const img = await createImageBitmap(original);
      const escala = Math.min(1, 512 / Math.max(img.width, img.height));
      const tela = document.createElement("canvas");
      tela.width = Math.round(img.width * escala); tela.height = Math.round(img.height * escala);
      tela.getContext("2d")!.drawImage(img, 0, 0, tela.width, tela.height);
      const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, "image/png"));
      const lista = new DataTransfer();
      lista.items.add(new File([blob!], "logo.png", { type: "image/png" }));
      campo.files = lista.files;
      setPronto(true);
    } catch { campo.value = ""; }
  }
  return (<>
    <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" required aria-label="Arquivo do logo" onChange={converter} className="text-sm" />
    <button disabled={!pronto} className="btn-primary px-4 py-2 text-sm justify-self-start disabled:opacity-50">Enviar logo</button>
  </>);
}
