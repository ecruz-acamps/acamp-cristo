import "server-only";
import { readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { lerEstado, lerResultado } from "./ha.mjs";

const pasta = () => process.env.ATUALIZACAO_DIR || path.join(process.cwd(), "atualizacao");
const ler = (nome: string) => readFile(path.join(pasta(), "status", nome), "utf8").catch(() => "");
const quando = (...p: string[]) => stat(path.join(pasta(), ...p)).then((s) => s.mtimeMs, () => 0);

export async function situacaoHa() {
  const [estado, resultado, quandoResultado, pedido] = await Promise.all([
    ler("ha.json"), ler("ha-resultado"), quando("status", "ha-resultado"), quando("pedido", "ha"),
  ]);
  const e = lerEstado(estado);
  return {
    estado: e,
    resultado: lerResultado(resultado),
    quandoResultado,
    pedido: pedido > 0,
    semResposta: pedido > 0 && Date.now() - pedido > 60_000,
    parado: Boolean(e?.papel) && Date.now() - Date.parse(e!.atualizadoEm) > 3 * 60_000,
  };
}
export type SituacaoHa = Awaited<ReturnType<typeof situacaoHa>>;

/** Grava de uma vez (nome temporário e rename): o servidor nunca lê um pedido pela metade. */
export async function pedirHa(texto: string) {
  const destino = path.join(pasta(), "pedido", "ha");
  await writeFile(`${destino}.tmp`, texto, { mode: 0o600 });
  await rename(`${destino}.tmp`, destino);
}
