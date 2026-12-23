"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";

const PERMS = ["quadrante.editar", "quadrante.setor"];

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, PERMS);
  const editar = pode(permissoes, "quadrante.editar");
  const t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 200);
  const tipo = t("acao"), a = acampamento.id, id = t("id");
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      let feito = 0;
      if (tipo === "incluir" && editar) {
        let pessoa = t("pessoa");
        if (pessoa.startsWith("f:")) { // ex-campista ainda sem cadastro de pessoa
          const [p] = await tx`insert into app.pessoa (acampamento_id, nome, celular, cidade, sexo, pre_ficha_id)
            select acampamento_id, nome_completo, telefone, cidade, dados->>'sexo', id from app.pre_ficha
            where id = ${pessoa.slice(2)} and status = 'participou' returning id`;
          pessoa = p?.id ?? "";
        } else if (!pessoa && t("nome").length >= 3) {
          const [p] = await tx`insert into app.pessoa (acampamento_id, nome) values (${a}, ${t("nome")}) returning id`;
          pessoa = p.id;
        }
        if (pessoa) feito = (await tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id, funcao)
          values (${a}, ${edicaoId}, ${pessoa}, ${t("setor")}, ${t("funcao")})`).count;
      } else if (tipo === "cargo" && editar) {
        feito = (await tx`update app.servo set setor_id = ${t("setor")}, funcao = ${t("funcao")} where id = ${id} and edicao_id = ${edicaoId}`).count;
      } else if (tipo === "retirar" && editar) {
        feito = (await tx`delete from app.servo where id = ${id} and edicao_id = ${edicaoId}`).count;
      } else if (tipo === "resposta") {
        const resposta = t("resposta"), motivo = t("motivo");
        const status = resposta === "SIM" || resposta === "AGUARDANDO" ? "ATIVO" : resposta;
        if (status !== "ATIVO" && !motivo) return false;
        feito = (await tx`update app.servo set status = ${status}, confirmado = ${resposta === "SIM"},
          motivo = ${status === "ATIVO" ? null : motivo} where id = ${id} and edicao_id = ${edicaoId}`).count;
      } else if (tipo === "camiseta") {
        // a camiseta fica na pessoa; só altera quem a tela mostra para este usuário (RLS de servo)
        feito = (await tx`select app.definir_camiseta(${id}, ${edicaoId}, ${t("camiseta") || null}) as ok`)[0].ok ? 1 : 0;
      }
      if (feito) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"servo." + tipo}, ${tx.json({ edicao: edicaoId, servo: id })})`;
      return feito > 0;
    });
  } catch { ok = false; }
  redirect(`/${slug}/servos/${edicaoId}${ok ? "" : "?erro=1"}`);
}
