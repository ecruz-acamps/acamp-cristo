"use server";
import { revalidatePath } from "next/cache";
import { duasEtapas } from "@/lib/auth";

export async function acaoDuasEtapas(_antes: { erro?: string; reservas?: string[] }, dados: FormData) {
  const passo = String(dados.get("passo"));
  if (passo !== "preparar" && passo !== "ativar" && passo !== "desativar") return {};
  const r = await duasEtapas(passo, String(dados.get("senha") ?? ""), String(dados.get("codigo") ?? ""));
  if (!r.erro) revalidatePath("/conta");
  return r;
}
