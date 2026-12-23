import "server-only";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { estadoEfetivo } from "./atualizacao-estado.mjs";

const pasta = () => process.env.ATUALIZACAO_DIR || path.join(process.cwd(), "atualizacao");
const ler = (nome: string) => readFile(path.join(pasta(), "status", nome), "utf8").catch(() => "");
const quando = (...p: string[]) => stat(path.join(pasta(), ...p)).then((s) => s.mtimeMs, () => 0);

/** Atualizar afeta todos os acampamentos: só o administrador do servidor (ADMIN_PLATAFORMA no .env). */
export function adminDoServidor(email: string) {
  const dono = process.env.ADMIN_PLATAFORMA?.trim().toLowerCase();
  return Boolean(dono) && dono === email.trim().toLowerCase();
}

export async function situacao() {
  const [versao, estado, novidades, log, erro, tLog, verificado, pedido] = await Promise.all([
    ler("versao"), ler("estado"), ler("novidades.txt"), ler("log.txt"), ler("erro"),
    quando("status", "log.txt"), quando("status", "novidades.txt"), quando("pedido", "atualizar"),
  ]);
  return {
    instalado: versao !== "",
    versao: versao.trim().slice(0, 7),
    estado: estadoEfetivo(estado.trim(), Date.now() - tLog),
    novidades: novidades.split("\n").filter(Boolean),
    log: log.slice(-8000),
    erro: erro.trim(),
    verificado,
    pedido: pedido > 0,
    semResposta: pedido > 0 && Date.now() - pedido > 60_000,
  };
}
export type Situacao = Awaited<ReturnType<typeof situacao>>;

export const pedir = (o: "atualizar" | "verificar") => writeFile(path.join(pasta(), "pedido", o), "");
