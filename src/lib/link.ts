import "server-only";
import { createHash, randomBytes } from "node:crypto";
export const resumo = (t: string) => createHash("sha256").update(t).digest("hex");
export function novoCodigo() {
  const codigo = randomBytes(32).toString("base64url");
  return { codigo, hash: resumo(codigo) };
}
