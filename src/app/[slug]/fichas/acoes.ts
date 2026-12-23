"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { retirar } from "@/lib/edicoes.mjs";
import { desistir, gravar } from "@/lib/fichas.mjs";

export type Estado = { erro?: string; existe?: string; vez: number; valores?: Record<string, string> };

export async function salvar(slug: string, edicaoId: string, fichaId: string | null, anterior: Estado, dados: FormData): Promise<Estado> {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  const entrada = Object.fromEntries([...dados].map(([k, v]) => [k, String(v)]));
  const a = acampamento.id;
  try {
    await noContexto(contaId, a, async (tx) => {
      const id = await gravar(tx, a, edicaoId, fichaId, entrada);
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${fichaId ? "ficha.editar" : "ficha.criar"}, ${tx.json({ edicao: edicaoId, ficha: id })})`;
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    const volta = { vez: anterior.vez + 1, valores: entrada };
    if (m.startsWith("campo:existe:")) return { ...volta, existe: m.split(":")[2], erro: "Já há alguém com esse nome ou CPF na fila. Use a ficha dessa pessoa ou marque que é outra." };
    if (m === "campo:numero-em-uso") return { ...volta, erro: "Esse número de ficha já está em uso nesta edição." };
    if (m === "campo:numero-online") return { ...volta, erro: "Esta pessoa veio pela ficha online: o número é o do cartão." };
    if (m.startsWith("campo:")) return { ...volta, erro: `Confira o campo: ${m.slice(6)}.` };
    if (m.includes("TRAVA")) return { ...volta, erro: "Trava de separação impede essa tribo." };
    return { ...volta, erro: "Não foi possível salvar." };
  }
  redirect(`/${slug}/fichas/${edicaoId}?ok=1`);
}

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "");
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      let feito = false;
      if (t("acao") === "desistir") feito = await desistir(tx, a, edicaoId, t("ficha"), t("motivo"));
      else if (t("acao") === "retirar") feito = await retirar(tx, a, edicaoId, t("ficha"));
      else if (t("acao") === "valor") {
        const v = Number(t("valor").replace(",", "."));
        if (t("valor") && v >= 0) feito = (await tx`update app.edicao set valor_campista = ${v} where id = ${edicaoId} and encerrada_em is null`).count > 0;
      }
      if (feito) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"ficha." + t("acao")}, ${tx.json({ edicao: edicaoId, ficha: t("ficha") || null })})`;
      return feito;
    });
  } catch { ok = false; }
  redirect(`/${slug}/fichas/${edicaoId}?${ok ? "ok=1" : "erro=1"}`);
}
