"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { novoCodigo } from "@/lib/link";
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

/** Devolve o caminho uma única vez (não passa pela URL nem fica gravado em texto). */
export async function gerarLink(slug: string, id: string): Promise<string> {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!podeAgirNaFila(permissoes) || !/^\d{1,18}$/.test(id)) return "";
  const { codigo, hash } = novoCodigo();
  const ok = await noContexto(contaId, acampamento.id, async (tx) => {
    const r = await tx`update app.pre_ficha set acesso_hash = ${hash} where id = ${id}`;
    if (!r.count) return false;
    await tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
      values (${acampamento.id}, ${id}, 'edicao', 'Novo link de acompanhamento gerado')`;
    return true;
  });
  return ok ? `/${slug}/acompanhar/${codigo}` : "";
}
