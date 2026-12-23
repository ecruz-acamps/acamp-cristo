"use server";
import { notFound } from "next/navigation";
import { contaDaSessao, exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { adminDoServidor, pedir } from "@/lib/atualizacao";

export async function solicitar(slug: string, o: "atualizar" | "verificar"): Promise<{ erro?: string }> {
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  if (!adminDoServidor((await contaDaSessao()).email) || (o !== "atualizar" && o !== "verificar")) notFound();
  try {
    await pedir(o);
  } catch {
    return { erro: "Não foi possível registrar o pedido. Rode ./instalar.sh no servidor." };
  }
  if (o === "atualizar") await noContexto(contaId, acampamento.id, async (tx) => {
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${acampamento.id}, ${contaId}, 'sistema.atualizar', ${tx.json({})})`;
  });
  return {};
}
