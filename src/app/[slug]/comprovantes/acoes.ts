"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function acaoComprovante(slug: string, volta: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "").trim();
  const id = t("comprovante"), ficha = t("ficha"), tipo = t("acao");
  const ok = await noContexto(contaId, a, async (tx) => {
    const anotar = (acao: string, detalhe: Record<string, string>) => tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${a}, ${contaId}, ${acao}, ${tx.json(detalhe)})`;
    // o RLS decide: ligar, tirar e apagar é de quem edita pré-fichas; conferir, também do núcleo da ficha
    if (tipo === "conferir" || tipo === "desfazer") {
      const sim = tipo === "conferir";
      const r = await tx`update app.ficha_online set pago_conferido_em = ${sim ? new Date() : null}, pago_conferido_por = ${sim ? contaId : null} where id = ${ficha}`;
      if (r.count) await anotar(sim ? "pagamento.conferido" : "pagamento.desfeito", { ficha_online: ficha });
      return r.count > 0;
    }
    let r;
    if (tipo === "ligar") r = await tx`update app.comprovante c set ficha_id = f.id, ligado_por = 'equipe' from app.ficha_online f
      where c.id = ${id} and f.edicao_id = ${t("edicao")} and f.numero = ${Number(t("numero")) || 0} and f.status <> 'DISPONIVEL'`;
    else if (tipo === "tirar") r = await tx`update app.comprovante set ficha_id = null, ligado_por = 'tirado pela equipe' where id = ${id}`;
    else if (tipo === "apagar") r = await tx`delete from app.comprovante where id = ${id}`;
    if (r?.count) await anotar(`comprovante.${tipo === "ligar" ? "ligado" : tipo === "tirar" ? "tirado" : "apagado"}`, { comprovante: id });
    return !!r?.count;
  }).catch(() => false);
  const destino = volta.startsWith(`/${slug}/`) ? volta : `/${slug}/comprovantes`;
  redirect(`${destino}?${ok ? "ok=1" : "aviso=" + encodeURIComponent("Não foi possível aplicar. Confira o número da ficha e o seu acesso.")}`);
}
