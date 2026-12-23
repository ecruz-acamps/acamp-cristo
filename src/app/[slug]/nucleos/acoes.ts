"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function acao(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "nucleos.editar");
  const t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 120);
  const tipo = t("acao"), a = acampamento.id;
  let ok = true;
  try {
    await noContexto(contaId, a, async (tx) => {
      if (tipo === "novo") await tx`insert into app.nucleo (acampamento_id, nome) values (${a}, ${t("nome")})`;
      else if (tipo === "area") await tx`insert into app.nucleo_area (acampamento_id, nucleo_id, uf, cidade, bairro)
        values (${a}, ${t("nucleo")}, ${t("uf").toUpperCase()}, ${t("cidade")}, ${t("bairro") || null})`;
      else if (tipo === "tirar_area") await tx`delete from app.nucleo_area where id = ${t("id")}`;
      else if (tipo === "responsavel") await tx`insert into app.pessoa_nucleo values (${a}, ${t("pessoa")}, ${t("nucleo")}) on conflict do nothing`;
      else if (tipo === "tirar_responsavel") await tx`delete from app.pessoa_nucleo where pessoa_id = ${t("pessoa")} and nucleo_id = ${t("nucleo")}`;
      else throw new Error("ação desconhecida");
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"nucleo." + tipo}, ${tx.json(Object.fromEntries([...dados].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)])))})`;
    });
  } catch {
    ok = false;
  }
  redirect(`/${slug}/nucleos${ok ? "" : "?erro=1"}`);
}
