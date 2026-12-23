"use client";
import { useState } from "react";

/** Recorta em retrato 3:4, reduz e converte para JPEG no aparelho (sai leve e sem dados da câmera). */
async function preparar(arquivo: File): Promise<File> {
  const img = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  let lw = img.width, lh = Math.round((lw * 4) / 3);
  if (lh > img.height) { lh = img.height; lw = Math.round((lh * 3) / 4); }
  const escala = Math.min(1, 640 / lh);
  const c = document.createElement("canvas");
  c.width = Math.max(32, Math.round(lw * escala)); c.height = Math.max(32, Math.round(lh * escala));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, Math.round((img.width - lw) / 2), Math.round((img.height - lh) / 2), lw, lh, 0, 0, c.width, c.height);
  img.close();
  for (const q of [0.86, 0.75, 0.62, 0.5]) {
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", q));
    if (b && b.size <= 200 * 1024) return new File([b], "foto.jpg", { type: "image/jpeg" });
  }
  throw new Error("grande");
}

export function CampoFoto({ rotulo, erro, required }: { rotulo: string; erro?: string; required?: boolean }) {
  const [previa, setPrevia] = useState("");
  const [falha, setFalha] = useState("");
  return (
    <label>{rotulo}
      <input type="file" name="foto" accept="image/*" required={required} onChange={async (e) => {
        const campo = e.currentTarget, arquivo = campo.files?.[0];
        setFalha(""); setPrevia("");
        if (!arquivo) return;
        try {
          const pronta = await preparar(arquivo);
          const troca = new DataTransfer(); troca.items.add(pronta); campo.files = troca.files;
          setPrevia(URL.createObjectURL(pronta));
        } catch { campo.value = ""; setFalha("Não consegui ler essa imagem. Tente outra foto (JPG ou PNG)."); }
      }} />
      {previa && <img src={previa} alt="Prévia da foto" width={84} height={112} style={{ borderRadius: 8, marginTop: 6 }} />}
      {(falha || erro) && <span className="erro">{falha || erro}</span>}
    </label>
  );
}
