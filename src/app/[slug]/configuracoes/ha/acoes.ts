"use server";
import { notFound } from "next/navigation";
import { contaDaSessao, exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { adminDoServidor } from "@/lib/atualizacao";
import { pedirHa } from "@/lib/alta-disponibilidade";
import { montarPedido } from "@/lib/ha.mjs";

export async function solicitarHa(slug: string, acao: string, campos: Record<string, string> = {}): Promise<{ erro?: string }> {
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  if (!adminDoServidor((await contaDaSessao()).email)) notFound();
  const { texto, erro } = montarPedido(acao, campos);
  if (!texto) return { erro };
  // registra antes: desativar ou alternar podem derrubar o sistema logo em seguida
  await noContexto(contaId, acampamento.id, async (tx) => {
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${acampamento.id}, ${contaId}, ${`sistema.ha.${acao}`}, ${tx.json({})})`;
  });
  try {
    await pedirHa(texto);
  } catch {
    return { erro: "Não foi possível registrar o pedido. Rode ./instalar.sh no servidor." };
  }
  return {};
}
