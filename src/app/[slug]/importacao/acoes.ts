"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { conferir, lerPlanilha } from "@/lib/importacao.mjs";

const UUID = /^[0-9a-f-]{36}$/;

export async function enviar(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const arquivo = dados.get("arquivo");
  let destino = `/${slug}/importacao`;
  try {
    if (!(arquivo instanceof File) || !arquivo.size) throw new Error("Escolha o arquivo.");
    if (arquivo.size > 4 * 1024 * 1024) throw new Error("Arquivo grande demais (máximo 4 MB).");
    const conteudo = Buffer.from(await arquivo.arrayBuffer());
    const registros = lerPlanilha(conteudo);
    const id = await noContexto(contaId, acampamento.id, async (tx) => {
      const r = await conferir(tx, registros);
      await tx`delete from app.importacao where aplicada_em is null`; // só uma conferência pendente por vez
      const [l] = await tx`insert into app.importacao (acampamento_id, arquivo, conteudo, resumo, pendencias)
        values (${acampamento.id}, ${arquivo.name.slice(0, 200)}, ${conteudo}, ${tx.json(r.resumo)}, ${tx.json(r.pendencias)}) returning id`;
      return l.id as string;
    });
    destino += `?lote=${id}`;
  } catch (e) {
    // só as mensagens escritas por nós vão para a tela
    const m = e instanceof Error && !("code" in e) ? e.message : "Não foi possível ler a planilha.";
    destino += `?erro=${encodeURIComponent(m.slice(0, 300))}`;
  }
  redirect(destino);
}

export async function aplicar(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const id = String(dados.get("lote") ?? "");
  let gravadas = -1;
  if (UUID.test(id)) gravadas = await noContexto(contaId, acampamento.id, async (tx) => {
    const [l] = await tx`select conteudo from app.importacao where id = ${id} and aplicada_em is null`;
    if (!l) return -1;
    const r = await conferir(tx, lerPlanilha(l.conteudo)); // confere de novo: o sistema pode ter mudado
    const [{ n }] = await tx`select app.importacao_aplicar(${id}, ${tx.json(r.fichas)}, ${tx.json(r.resumo)}, ${tx.json(r.pendencias)}) as n`;
    if (n >= 0) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'prefichas.importar', ${tx.json({ lote: id, fichas: n })})`;
    return n as number;
  });
  redirect(`/${slug}/importacao${gravadas >= 0 ? `?lote=${id}&ok=${gravadas}` : "?erro=Essa+confer%C3%AAncia+n%C3%A3o+vale+mais."}`);
}

export async function desfazer(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const id = String(dados.get("lote") ?? "");
  let usadas = -1;
  if (UUID.test(id)) usadas = await noContexto(contaId, acampamento.id, async (tx) => {
    const [{ n }] = await tx`select app.importacao_desfazer(${id}, ${dados.has("forcar")}) as n`;
    if (n < 0) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'prefichas.importacao_desfazer', ${tx.json({ lote: id })})`;
    return n as number;
  });
  redirect(`/${slug}/importacao${usadas >= 0 ? `?lote=${id}&usadas=${usadas}` : "?desfeito=1"}`);
}
