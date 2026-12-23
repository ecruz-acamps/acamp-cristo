"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  const t = (k: string) => String(dados.get(k) ?? "");
  const a = acampamento.id, tipo = t("acao");
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      let n = 0;
      if (tipo === "config") {
        n = (await tx`update app.edicao set cerco_aberto = ${dados.has("aberto")}, cerco_max = ${Number(t("max"))},
          cerco_codigo = coalesce(cerco_codigo, ${randomBytes(12).toString("base64url")}) where id = ${edicaoId} and encerrada_em is null`).count;
      } else if (tipo === "novolink") {
        n = (await tx`update app.edicao set cerco_codigo = ${randomBytes(12).toString("base64url")} where id = ${edicaoId} and encerrada_em is null`).count;
      } else if (tipo === "hora") {
        const hora = t("hora") === "" ? null : Number(t("hora"));
        n = (await tx`update app.servo set cerco_hora = ${hora}, cerco_em = ${hora === null ? null : new Date()}
          where id = ${t("servo")} and edicao_id = ${edicaoId}`).count;
      }
      if (n) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"cerco." + tipo}, ${tx.json({ edicao: edicaoId })})`;
      return n > 0;
    });
  } catch { ok = false; }
  redirect(`/${slug}/escala/${edicaoId}${ok ? "" : "?erro=1"}`);
}
