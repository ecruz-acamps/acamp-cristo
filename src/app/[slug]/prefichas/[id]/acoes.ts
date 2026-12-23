"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { agir } from "@/lib/fila.mjs";

export async function acao(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!podeAgirNaFila(permissoes)) redirect(`/${slug}/prefichas`);
  if (!/^\d{1,18}$/.test(id)) redirect(`/${slug}/prefichas`);
  const ok = await noContexto(contaId, acampamento.id, (tx) => agir(tx, {
    acampamentoId: acampamento.id, id, acao: String(dados.get("acao")),
    status: String(dados.get("status")), texto: String(dados.get("texto") ?? "").trim().slice(0, 1000),
  }));
  redirect(`/${slug}/prefichas/${id}${ok ? "" : "?erro=1"}`);
}
