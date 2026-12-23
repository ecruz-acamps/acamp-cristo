"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { vincular } from "@/lib/casais.mjs";

export async function acaoCasal(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const num = (v: string) => /^\d{1,18}$/.test(v);
  if (!podeAgirNaFila(permissoes) || !num(id)) redirect(`/${slug}/prefichas`);
  const t = (k: string) => String(dados.get(k) ?? "").trim();
  const a = acampamento.id, tipo = t("acao");
  const ok = await noContexto(contaId, a, async (tx) => {
    // só age em ficha que a pessoa enxerga
    const [f] = await tx`select conjuge_id::text from app.pre_ficha where id = ${id}`;
    if (!f) return false;
    const anotar = (texto: string) => tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto)
      values (${a}, ${id}, ${tipo === "ligar" || tipo === "desligar" ? "conjuge" : "preferencia"}, ${texto})`;
    if (tipo === "ligar" && num(t("outro")) && t("outro") !== id) {
      const [o] = await tx`select nome_completo from app.pre_ficha where id = ${t("outro")}`;
      if (!o) return false;
      await vincular(tx, id, t("outro"));
      await anotar(`Cônjuge ligado: ${o.nome_completo}`);
    } else if (tipo === "desligar" && f.conjuge_id) {
      await tx`update app.pre_ficha set conjuge_id = null where id in (${id}, ${f.conjuge_id})`;
      await anotar("Vínculo de cônjuge desfeito");
    } else if (tipo === "revogar" && num(t("preferencia"))) {
      const r = await tx`update app.preferencia set revogada_em = now(), motivo_revogacao = 'revogada pela equipe'
        where id = ${t("preferencia")} and pre_ficha_id = ${id} and revogada_em is null`;
      if (!r.count) return false;
      await anotar("Preferência revogada");
    } else if (tipo === "manual" && num(t("numero")) && Number(t("numero")) > 0 && t("nome")) {
      const r = await tx`insert into app.preferencia (acampamento_id, pre_ficha_id, modalidade, numero, edicoes, origem, conjuge_nome, observacao)
        select ${a}, ${id}, ${t("modalidade")}, ${Number(t("numero"))}, preferencia_edicoes, 'manual', ${t("nome").slice(0, 150)}, ${t("observacao").slice(0, 1000) || null}
        from app.acampamento where preferencia_edicoes > 0 on conflict do nothing`;
      if (!r.count) return false;
      await anotar(`Preferência registrada: cônjuge ${t("nome")} fez o ${t("numero")}º`);
    } else return false;
    return true;
  }).catch(() => false);
  redirect(`/${slug}/prefichas/${id}${ok ? "" : "?erro=casal"}`);
}
