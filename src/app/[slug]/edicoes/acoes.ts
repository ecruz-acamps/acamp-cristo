"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { definirTribo, desfazerQuemFez, encerrar, incluir, reabrir, registrarQuemFez, retirar } from "@/lib/edicoes.mjs";
import { moverMissao } from "@/lib/missoes.mjs";

export async function criar(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  const t = (k: string) => String(dados.get(k) ?? "");
  let ok = true;
  try {
    await noContexto(contaId, acampamento.id, (tx) => tx`insert into app.edicao (acampamento_id, modalidade, numero, data_inicio, data_fim, encerrada_em)
      values (${acampamento.id}, ${t("modalidade")}, ${Number(t("numero"))}, ${t("inicio") || null}, ${t("fim") || null}, ${dados.has("passada") ? new Date() : null})`);
  } catch { ok = false; }
  redirect(`/${slug}/edicoes${ok ? "" : "?erro=1"}`);
}

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, String(dados.get("acao")) === "encerrar" ? "*" : "prefichas.editar");
  const tipo = String(dados.get("acao")), ficha = String(dados.get("ficha") ?? ""), a = acampamento.id;
  let ok = false, trava = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      let feito = false;
      if (tipo === "incluir") feito = await incluir(tx, a, edicaoId, ficha);
      else if (tipo === "registrar") feito = await registrarQuemFez(tx, a, edicaoId, ficha, String(dados.get("tribo") ?? "") || null);
      else if (tipo === "desfazer") feito = await desfazerQuemFez(tx, a, edicaoId, ficha);
      else if (tipo === "retirar") feito = await retirar(tx, a, edicaoId, ficha);
      else if (tipo === "tribo") feito = await definirTribo(tx, edicaoId, ficha, String(dados.get("tribo")) || null);
      else if (tipo === "encerrar" && dados.get("confirmo") === "on") feito = await encerrar(tx, a, edicaoId);
      else if (tipo === "reabrir" && dados.get("confirmo") === "on") feito = await reabrir(tx, a, edicaoId);
      if (feito) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"edicao." + tipo}, ${tx.json({ edicao: edicaoId, ficha })})`;
      return feito;
    });
  } catch (e) { ok = false; trava = String(e).includes("TRAVA"); }
  redirect(`/${slug}/edicoes/${edicaoId}${ok ? "" : trava ? "?erro=trava" : "?erro=1"}`);
}

export async function mover(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  const id = String(dados.get("id") ?? ""), passo = Number(dados.get("passo"));
  if (/^[0-9a-f-]{36}$/.test(id)) await noContexto(contaId, acampamento.id, (tx) => moverMissao(tx, id, passo));
  redirect(`/${slug}/edicoes`);
}

export async function excluir(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const a = acampamento.id;
  let ok = false, numeroErrado = false;
  if (/^[0-9a-f-]{36}$/.test(edicaoId)) ok = await noContexto(contaId, a, async (tx) => {
    const [e] = await tx`select numero, modalidade from app.edicao where id = ${edicaoId}`;
    // confirmação: o número da edição, digitado
    if (!e) return false;
    if (String(dados.get("numero")).trim() !== String(e.numero)) { numeroErrado = true; return false; }
    const [{ feito }] = await tx`select app.edicao_excluir(${edicaoId}) as feito`;
    if (feito) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${a}, ${contaId}, 'edicao.excluir', ${tx.json({ edicao: edicaoId, numero: e.numero, modalidade: e.modalidade })})`;
    return feito as boolean;
  });
  redirect(ok ? `/${slug}/edicoes` : `/${slug}/edicoes/${edicaoId}?erro=${numeroErrado ? "numero" : "1"}`);
}
