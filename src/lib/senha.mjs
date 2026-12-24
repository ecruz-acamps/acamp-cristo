import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derivar = promisify(scrypt);

export async function gerarHash(senha) {
  const sal = randomBytes(16);
  const h = await derivar(senha, sal, 64);
  return `scrypt$${sal.toString("hex")}$${h.toString("hex")}`;
}
export async function conferirSenha(senha, guardado) {
  const [, sal, h] = guardado.split("$");
  if (!h) return false; // conta que só entra pelo Google/Microsoft
  const esperado = Buffer.from(h, "hex");
  return timingSafeEqual(await derivar(senha, Buffer.from(sal, "hex"), esperado.length), esperado);
}
