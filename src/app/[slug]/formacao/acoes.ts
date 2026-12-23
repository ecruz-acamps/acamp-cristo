"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { FORMAS } from "@/lib/pagamentos.mjs";

const dinheiro = (v: string) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw new Error("valor inválido");
  return n;
};

export async function salvar(slug: string, edicaoId: string, servoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  const t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 200);
  const a = acampamento.id;
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      const presenca = [1, 2, 3].map((n) => t(`f${n}`) === "" ? null : t(`f${n}`) === "sim");
      const motivo = [1, 2, 3].map((n, i) => presenca[i] === false ? t(`m${n}`) || null : null);
      const feito = await tx`update app.servo set formacao1 = ${presenca[0]}, formacao2 = ${presenca[1]}, formacao3 = ${presenca[2]},
        motivo_falta1 = ${motivo[0]}, motivo_falta2 = ${motivo[1]}, motivo_falta3 = ${motivo[2]}
        where id = ${servoId} and edicao_id = ${edicaoId}`;
      if (!feito.count) return false;
      const forma = FORMAS.includes(t("forma")) ? t("forma") : null;
      await tx`insert into app.servo_pagamento (servo_id, acampamento_id, forma, valor, pago)
        values (${servoId}, ${a}, ${forma}, ${dinheiro(t("valor"))}, ${dados.has("pago")})
        on conflict (servo_id) do update set forma = excluded.forma, valor = excluded.valor, pago = excluded.pago`;
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, 'servo.formacao_pagamento', ${tx.json({ servo: servoId, forma, pago: dados.has("pago") })})`;
      return true;
    });
  } catch { ok = false; }
  redirect(`/${slug}/formacao/${edicaoId}${ok ? "" : "?erro=1"}`);
}

export async function salvarValores(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  let ok = false;
  try {
    const interna = dinheiro(String(dados.get("interna") ?? "")), externa = dinheiro(String(dados.get("externa") ?? ""));
    ok = await noContexto(contaId, acampamento.id, async (tx) => {
      const feito = await tx`update app.edicao set valor_interna = ${interna!}, valor_externa = ${externa!}
        where id = ${edicaoId} and encerrada_em is null`;
      if (feito.count) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${acampamento.id}, ${contaId}, 'edicao.valores', ${tx.json({ edicao: edicaoId, interna, externa })})`;
      return feito.count > 0;
    });
  } catch { ok = false; }
  redirect(`/${slug}/formacao/${edicaoId}${ok ? "" : "?erro=1"}`);
}
