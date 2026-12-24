"use server";
import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { avisar } from "@/lib/whatsapp";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { novoCodigo } from "@/lib/link";
import { contraSenha, criarFaixa } from "@/lib/ficha-online.mjs";

const RESPOSTAS: Record<string, string> = {
  numero: "Este número já está numa ficha de papel desta edição.", ja: "Esta pessoa já está numa edição aberta.",
  situacao: "A ficha mudou de situação ou faltou o motivo.", encerrada: "Edição encerrada.",
  "na-edicao": "A pessoa já está na edição: registre a desistência em Fichas dos neocampistas.", negado: "Sem acesso a esta ficha.",
};

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "");
  const gestor = permissoes.includes("*") || permissoes.includes("prefichas.editar");
  const id = t("ficha");
  let aviso = "Não foi possível aplicar.";
  try {
    aviso = await noContexto(contaId, a, async (tx) => {
      const tipo = t("acao");
      let r = "Não foi possível aplicar.";
      if (tipo === "abrir" || tipo === "fechar") {
        if (!gestor) return r;
        const n = await tx`update app.edicao set ficha_aberta = ${tipo === "abrir"}, ficha_codigo = coalesce(ficha_codigo, ${novoCodigo().codigo})
          where id = ${edicaoId} and encerrada_em is null`;
        if (n.count) r = "ok";
      } else if (tipo === "faixa") {
        if (!gestor) return r;
        const n = await criarFaixa(tx, a, edicaoId, t("nucleo"), Number(t("de")), Number(t("ate")), randomInt);
        r = n ? "ok" : "Nenhum cartão criado: confira o intervalo (até 300 por vez) e se os números estão livres.";
      } else if (tipo === "excluir") {
        const n = await tx`delete from app.ficha_online where id = ${id} and edicao_id = ${edicaoId} and status = 'DISPONIVEL'`;
        if (n.count) r = "ok";
      } else if (tipo === "limpar") {
        if (gestor && (await tx`select app.ficha_limpar(${id}) as ok`)[0].ok) r = "ok";
      } else if (tipo === "senha") {
        const n = await tx`update app.ficha_online set contra_senha = ${contraSenha(randomInt)} where id = ${id} and status <> 'APROVADA'`;
        if (n.count) r = "ok";
      } else if (tipo === "devolver") {
        if (!t("motivo").trim()) return "Escreva o que precisa corrigir.";
        const n = await tx`update app.ficha_online set status = 'DEVOLVIDA', motivo_devolucao = ${t("motivo").trim().slice(0, 500)}
          where id = ${id} and status = 'ENVIADA'`;
        if (n.count) r = "ok";
      } else if (tipo === "aprovar" || tipo === "desistir") {
        const [{ x }] = tipo === "aprovar"
          ? await tx`select app.ficha_aprovar(${id}) as x`
          : await tx`select app.ficha_desistir(${id}, ${t("motivo")}) as x`;
        r = x === "ok" ? "ok" : RESPOSTAS[x as string] ?? r;
      }
      if (r === "ok" && tipo !== "aprovar") await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"ficha_online." + tipo}, ${tx.json({ edicao: edicaoId, ficha: id || null })})`;
      return r;
    });
  } catch { /* dado inválido: mostra o aviso genérico */ }
  if (aviso === "ok" && (t("acao") === "aprovar" || t("acao") === "devolver"))
    after(() => avisar(acampamento, id, t("acao") === "aprovar" ? "confirmacao" : "devolucao"));
  const volta = id && t("acao") !== "excluir" ? `/${slug}/fichas-online/${edicaoId}/${id}` : `/${slug}/fichas-online/${edicaoId}`;
  redirect(`${volta}?${aviso === "ok" ? "ok=1" : "aviso=" + encodeURIComponent(aviso)}`);
}
