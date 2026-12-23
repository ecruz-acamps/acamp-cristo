"use server";
import { revalidatePath } from "next/cache";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function acaoConta(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  if (!/^\d{1,18}$/.test(id)) return;
  await noContexto(contaId, acampamento.id, (tx) => tx`select app.part_equipe_agir(${id}, ${String(dados.get("acao"))})`);
  revalidatePath(`/${slug}/prefichas/${id}`);
}
