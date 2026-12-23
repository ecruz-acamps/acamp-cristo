"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { novoCodigo } from "@/lib/link";
import { pode } from "@/lib/permissoes.mjs";

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "quadrante.editar");
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 200);
  const tipo = t("acao"), id = t("candidato");
  let aviso = "Não foi possível aplicar.";
  try {
    aviso = await noContexto(contaId, a, async (tx) => {
      const falhou = "Não foi possível aplicar.";
      let feito = 0;
      if (tipo === "config") {
        feito = (await tx`update app.edicao set servir_aberto = ${t("aberto") === "1"}, servir_datas = ${t("datas").slice(0, 80) || null},
          servir_codigo = coalesce(servir_codigo, ${novoCodigo().codigo}) where id = ${edicaoId} and encerrada_em is null`).count;
      } else if (tipo === "recusar" || tipo === "reabrir") {
        feito = (await tx`update app.candidato set status = ${tipo === "recusar" ? "RECUSADO" : "PENDENTE"}
          where id = ${id} and edicao_id = ${edicaoId} and (status <> 'APROVADO' or servo_id is null)`).count;
      } else if (tipo === "aprovar") {
        if (!pode(permissoes, "*")) return "Só o administrador geral pode cadastrar servos.";
        const [c] = await tx`select nome, cpf, dados from app.candidato where id = ${id} and edicao_id = ${edicaoId} and status = 'PENDENTE' for update`;
        if (!c) return "Essa inscrição já foi tratada.";
        let pessoa = t("pessoa");
        if (!pessoa) {
          // pessoa nova não pode escapar da geladeira nem do bloqueio de quem já está cadastrado
          const [igual] = await tx`select 1 from app.pessoa where app.chave_local(nome) = app.chave_local(${c.nome})
            or regexp_replace(coalesce(cpf,''), '[^0-9]', '', 'g') = ${c.cpf} limit 1`;
          if (igual && !dados.has("homonimo")) return "Há um cadastro com o mesmo nome ou CPF. Escolha-o, ou marque que é outra pessoa.";
          if (igual && (await tx`select 1 from app.pessoa where regexp_replace(coalesce(cpf,''), '[^0-9]', '', 'g') = ${c.cpf}`).length) return "Este CPF já está cadastrado: escolha o cadastro.";
          if (igual && (await tx`select 1 from app.pessoa p where app.chave_local(p.nome) = app.chave_local(${c.nome})
            and (p.bloqueada_em is not null or app.geladeira_ate(p.id) is not null)`).length) return "Há alguém com esse nome bloqueado ou na geladeira: escolha o cadastro.";
          [{ id: pessoa }] = await tx`insert into app.pessoa (acampamento_id, nome, celular, cpf)
            values (${a}, ${c.nome}, ${c.dados.celular}, ${c.cpf}) returning id`;
        } else {
          await tx`update app.pessoa set celular = coalesce(nullif(celular,''), ${c.dados.celular}), cpf = coalesce(nullif(cpf,''), ${c.cpf}) where id = ${pessoa}`;
          if (pode(permissoes, "*") && t("autorizou").length >= 3) await tx`insert into app.liberacao (acampamento_id, edicao_id, pessoa_id, autorizado_por)
            values (${a}, ${edicaoId}, ${pessoa}, ${t("autorizou")}) on conflict do nothing`;
        }
        const [s] = await tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id) values (${a}, ${edicaoId}, ${pessoa}, ${t("setor")}) returning id`;
        feito = (await tx`update app.candidato set status = 'APROVADO', servo_id = ${s.id} where id = ${id}`).count;
      }
      if (!feito) return falhou;
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"inscricao." + tipo}, ${tx.json({ edicao: edicaoId, candidato: id || null })})`;
      return "ok";
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m.startsWith("REGRA: ")) aviso = m.slice(7);
    else if (m.includes("servo_edicao_id_pessoa_id_key")) aviso = "Essa pessoa já está no quadrante desta edição.";
  }
  redirect(`/${slug}/inscricoes/${edicaoId}?${aviso === "ok" ? "ok=1" : "aviso=" + encodeURIComponent(aviso)}`);
}
