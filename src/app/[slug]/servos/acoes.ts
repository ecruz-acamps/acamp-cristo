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
  // quem foi barrado, para o administrador poder liberar e repetir a ação
  const volta = new URLSearchParams();
  const autorizou = pode(permissoes, "*") ? t("autorizou") : "";
  let barrada = "";
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      let feito = 0;
      if (autorizou.length >= 3) await tx`insert into app.liberacao (acampamento_id, edicao_id, pessoa_id, autorizado_por)
        select ${a}, ${edicaoId}, p.id, ${autorizou} from app.pessoa p
        where p.id::text = ${t("pessoa")} or p.id in (select pessoa_id from app.servo where id::text = ${id}) on conflict do nothing`;
      if (tipo === "incluir" && editar) {
        let pessoa = t("pessoa");
        if (pessoa.startsWith("f:")) { // ex-campista ainda sem cadastro de pessoa
          const [p] = await tx`insert into app.pessoa (acampamento_id, nome, celular, cidade, sexo, pre_ficha_id)
            select acampamento_id, nome_completo, telefone, cidade, dados->>'sexo', id from app.pre_ficha
            where id = ${pessoa.slice(2)} and status = 'participou' returning id`;
          pessoa = p?.id ?? "";
        } else if (!pessoa && t("nome").length >= 3) {
          // cadastro novo com nome já existente escaparia da geladeira e do bloqueio
          const [igual] = await tx`select 1 from app.pessoa where app.chave_local(nome) = app.chave_local(${t("nome")}) limit 1`;
          if (igual) throw new Error("REGRA: Já existe alguém com esse nome. Escolha na lista; se for outra pessoa, cadastre em Pessoas.");
          const [p] = await tx`insert into app.pessoa (acampamento_id, nome) values (${a}, ${t("nome")}) returning id`;
          pessoa = p.id;
        }
        barrada = pessoa;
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
  } catch (e) {
    ok = false;
    const m = e instanceof Error ? e.message : "";
    if (m.startsWith("REGRA: ")) {
      volta.set("regra", m.slice(7));
      // nome novo: a pessoa não chegou a ser criada, não há o que liberar
      const existe = tipo === "incluir" ? (t("pessoa").startsWith("f:") ? "" : t("pessoa")) : barrada;
      for (const [k, v] of [["acao", tipo], ["pessoa", existe], ["id", id], ["setor", t("setor")], ["funcao", t("funcao")], ["resposta", t("resposta")]])
        if (v) volta.set(k, v);
    }
  }
  if (!ok && !volta.size) volta.set("erro", "1");
  redirect(`/${slug}/servos/${edicaoId}${ok ? "" : `?${volta}`}`);
}
