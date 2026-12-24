"use server";
import { chamarEvangelizacao } from "@/lib/chamar.mjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { moverNaOrdem } from "@/lib/ordem.mjs";
import { FORMAS } from "@/lib/pagamentos.mjs";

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
      if (tipo === "incluir" && pode(permissoes, "*")) {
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
          // quem é cadastrado direto como padre ou pregador fica restrito a esses setores
          const [destino] = await tx`select nome from app.setor where id = ${t("setor")}`;
          const padre = ["DIRETOR ESPIRITUAL", "CONDUÇÃO/PREGADOR"].includes(destino?.nome);
          const [p] = await tx`insert into app.pessoa (acampamento_id, nome, somente_padre) values (${a}, ${t("nome")}, ${padre}) returning id`;
          pessoa = p.id;
        }
        barrada = pessoa;
        if (pessoa) feito = (await tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id, funcao)
          values (${a}, ${edicaoId}, ${pessoa}, ${t("setor")}, ${t("funcao")})`).count;
      } else if (tipo === "integrantes" && editar) {
        // mantém coordenadores, auxiliares, apoio e o histórico de quem disse não ou desistiu
        const apagados = (await tx`delete from app.servo where edicao_id = ${edicaoId} and setor_id = ${t("setor")}
          and funcao = 'INTEGRANTE' and status = 'ATIVO'`).count;
        if (apagados) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
          values (${a}, ${contaId}, 'servos.excluir_integrantes', ${tx.json({ edicao: edicaoId, setor: t("setor"), quantidade: apagados })})`;
        feito = apagados;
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

/** Alteração de um campo direto na lista (salva ao mudar). Devolve a mensagem quando o banco recusa. */
export async function inline(slug: string, edicaoId: string, servoId: string, campo: "funcao" | "cerco" | "pago" | "resposta" | "retirar" | "forma" | "valor" | "camiseta" | "formacao1" | "formacao2" | "formacao3" | "ordem", valor: string, motivo = ""): Promise<{ error?: string }> {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, PERMS);
  const editar = pode(permissoes, "quadrante.editar"), a = acampamento.id;
  if (!editar && campo !== "resposta") return { error: "Sem permissão." };
  try {
    const feito = await noContexto(contaId, a, async (tx) => {
      let n = 0;
      if (campo === "funcao") n = (await tx`update app.servo set funcao = ${valor} where id = ${servoId} and edicao_id = ${edicaoId}`).count;
      else if (campo === "cerco") n = (await tx`update app.servo set cerco_hora = ${valor === "" ? null : Number(valor)},
        cerco_em = ${valor === "" ? null : new Date()} where id = ${servoId} and edicao_id = ${edicaoId}`).count;
      else if (campo === "pago") n = (await tx`insert into app.servo_pagamento (servo_id, acampamento_id, pago)
        select s.id, s.acampamento_id, ${valor === "sim"} from app.servo s join app.edicao e on e.id = s.edicao_id
        where s.id = ${servoId} and s.edicao_id = ${edicaoId} and e.encerrada_em is null
        on conflict (servo_id) do update set pago = excluded.pago`).count;
      else if (campo === "camiseta") n = (await tx`select app.definir_camiseta(${servoId}, ${edicaoId}, ${valor || null}) as ok`)[0].ok ? 1 : 0;
      else if (campo === "forma" || campo === "valor") {
        const forma = campo === "forma" && FORMAS.includes(valor) ? valor : null;
        const quantia = campo === "valor" && valor.trim() ? Number(valor.replace(",", ".")) : null;
        if (quantia !== null && !(Number.isFinite(quantia) && quantia >= 0)) return false;
        const base = tx`insert into app.servo_pagamento (servo_id, acampamento_id, forma, valor)
          select s.id, s.acampamento_id, ${forma}, ${quantia} from app.servo s join app.edicao e on e.id = s.edicao_id
          where s.id = ${servoId} and s.edicao_id = ${edicaoId} and e.encerrada_em is null`;
        n = (campo === "forma" ? await tx`${base} on conflict (servo_id) do update set forma = excluded.forma`
          : await tx`${base} on conflict (servo_id) do update set valor = excluded.valor`).count;
      } else if (campo.startsWith("formacao")) {
        const i = campo.slice(-1), presente = valor === "" ? null : valor === "sim";
        n = (await tx`update app.servo set ${tx(`formacao${i}`)} = ${presente}, ${tx(`motivo_falta${i}`)} = ${presente === false ? motivo.trim().slice(0, 200) || null : null}
          where id = ${servoId} and edicao_id = ${edicaoId}`).count;
      }
      else if (campo === "ordem") {
        const setor = await tx`select s.id, s.funcao, s.status, s.confirmado, s.ordem, p.nome from app.servo s join app.pessoa p on p.id = s.pessoa_id
          where s.edicao_id = ${edicaoId} and s.status = 'ATIVO' and s.setor_id = (select setor_id from app.servo where id = ${servoId})`;
        for (const x of moverNaOrdem([...setor], servoId, valor) ?? []) n += (await tx`update app.servo set ordem = ${x.ordem} where id = ${x.id}`).count;
      }
      else if (campo === "retirar") n = (await tx`delete from app.servo where id = ${servoId} and edicao_id = ${edicaoId}`).count;
      else {
        const status = valor === "SIM" || valor === "AGUARDANDO" ? "ATIVO" : valor;
        if (status !== "ATIVO" && !motivo.trim()) return false;
        n = (await tx`update app.servo set status = ${status}, confirmado = ${valor === "SIM"},
          motivo = ${status === "ATIVO" ? null : motivo.trim().slice(0, 200)} where id = ${servoId} and edicao_id = ${edicaoId}`).count;
      }
      if (n) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"servo." + campo}, ${tx.json({ edicao: edicaoId, servo: servoId })})`;
      return n > 0;
    });
    if (!feito) return { error: "Não salvou." };
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { error: m.startsWith("REGRA: ") ? m.slice(7) : "Não salvou." };
  }
  revalidatePath(`/${slug}/servos/${edicaoId}`);
  revalidatePath(`/${slug}/formacao/${edicaoId}`);
  revalidatePath(`/${slug}/meu-setor/${edicaoId}`);
  return {};
}

/** Arrastar para outro setor. Se o destino já tem coordenador, quem chega vira integrante. */
export async function mover(slug: string, edicaoId: string, servoId: string, setorId: string): Promise<{ error?: string; aviso?: string }> {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  try {
    const r = await noContexto(contaId, acampamento.id, async (tx) => {
      const [s] = await tx`select s.setor_id, s.funcao, p.nome from app.servo s join app.pessoa p on p.id = s.pessoa_id
        where s.id = ${servoId} and s.edicao_id = ${edicaoId} and s.status = 'ATIVO'`;
      if (!s || s.setor_id === setorId) return null;
      const [coord] = s.funcao === "COORDENADOR" ? await tx`select 1 from app.servo where edicao_id = ${edicaoId}
        and setor_id = ${setorId} and funcao = 'COORDENADOR' and status = 'ATIVO' limit 1` : [];
      await tx`update app.servo set setor_id = ${setorId}, funcao = ${coord ? "INTEGRANTE" : s.funcao}, ordem = null where id = ${servoId}`;
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${acampamento.id}, ${contaId}, 'servo.mover', ${tx.json({ edicao: edicaoId, servo: servoId, setor: setorId })})`;
      return `${s.nome} mudou de setor.${coord ? " Já havia coordenador: virou integrante." : ""}`;
    });
    if (r === null) return {};
    revalidatePath(`/${slug}/servos/${edicaoId}`);
    return { aviso: r };
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { error: m.startsWith("REGRA: ") ? m.slice(7) : "Não foi possível mover." };
  }
}

export type Chamada = { erro?: string; resumo?: string; barrados?: string[] };
/** Todos os neocampistas de uma edição entram na Evangelização desta. */
export async function chamar(slug: string, edicaoId: string, _: Chamada, dados: FormData): Promise<Chamada> {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const origem = String(dados.get("origem") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(origem)) return { erro: "Escolha a edição." };
  try {
    const r = await noContexto(contaId, acampamento.id, async (tx) => {
      const r = await chamarEvangelizacao(tx, acampamento.id, origem, edicaoId);
      if (r) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${acampamento.id}, ${contaId}, 'servo.chamar_evangelizacao', ${tx.json({ edicao: edicaoId, origem, adicionados: r.adicionados })})`;
      return r;
    });
    if (!r) return { erro: "Não foi possível chamar. Confira se a edição está aberta." };
    revalidatePath(`/${slug}/servos/${edicaoId}`);
    return { resumo: `${r.adicionados} adicionados à Evangelização${r.jaEstavam ? `, ${r.jaEstavam} já estavam nesta edição` : ""}${r.barrados.length ? `, ${r.barrados.length} com impedimento (não adicionados)` : ""}.`, barrados: r.barrados };
  } catch { return { erro: "Não foi possível chamar a Evangelização." }; }
}

/** Incluir a partir da edição de referência. As regras do banco (geladeira, liderança etc.) continuam valendo. */
export async function incluirDeReferencia(slug: string, edicaoId: string, pessoaId: string, setorId: string): Promise<{ error?: string; aviso?: string }> {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  try {
    const nome = await noContexto(contaId, acampamento.id, async (tx) => {
      const [p] = await tx`select nome, bloqueada_em from app.pessoa where id = ${pessoaId}`;
      if (!p) return null;
      if (p.bloqueada_em) throw new Error("REGRA: Pessoa bloqueada para servir.");
      await tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id) values (${acampamento.id}, ${edicaoId}, ${pessoaId}, ${setorId})`;
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${acampamento.id}, ${contaId}, 'servo.incluir', ${tx.json({ edicao: edicaoId, pessoa: pessoaId })})`;
      return p.nome as string;
    });
    if (!nome) return { error: "Pessoa não encontrada." };
    revalidatePath(`/${slug}/servos/${edicaoId}`);
    return { aviso: `${nome} incluído(a).` };
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { error: m.startsWith("REGRA: ") ? m.slice(7) : "Não foi possível incluir. A pessoa já pode estar nesta edição." };
  }
}

/** Voltar ao quadrante quem disse não, ou repescar quem desistiu (em qualquer setor). */
export async function repescar(slug: string, edicaoId: string, servoId: string, setorId: string | null): Promise<{ error?: string }> {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  try {
    const feito = await noContexto(contaId, acampamento.id, async (tx) => {
      const [s] = await tx`select setor_id, funcao from app.servo where id = ${servoId} and edicao_id = ${edicaoId} and status <> 'ATIVO'`;
      if (!s) return false;
      const destino = setorId ?? s.setor_id;
      const [coord] = s.funcao === "COORDENADOR" ? await tx`select 1 from app.servo where edicao_id = ${edicaoId}
        and setor_id = ${destino} and funcao = 'COORDENADOR' and status = 'ATIVO' limit 1` : [];
      await tx`update app.servo set status = 'ATIVO', confirmado = false, motivo = null, ordem = null, setor_id = ${destino},
        funcao = ${coord ? "INTEGRANTE" : s.funcao} where id = ${servoId}`;
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${acampamento.id}, ${contaId}, 'servo.repescar', ${tx.json({ edicao: edicaoId, servo: servoId })})`;
      return true;
    });
    if (!feito) return { error: "Não salvou." };
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { error: m.startsWith("REGRA: ") ? m.slice(7) : "Não salvou." };
  }
  revalidatePath(`/${slug}/registros/${edicaoId}`);
  return {};
}
