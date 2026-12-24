"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { definirTribo } from "@/lib/edicoes.mjs";
import { sortear } from "@/lib/sorteio.mjs";

export async function acao(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  const t = (k: string) => String(dados.get(k) ?? "");
  const a = acampamento.id, tipo = t("acao");
  let ok = false, sobrou = 0;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      const [e] = await tx`select 1 from app.edicao where id = ${edicaoId} and encerrada_em is null for update`;
      if (!e) return false;
      let n = 0;
      if (tipo === "sortear") {
        const pessoas = await tx`select f.id::text, f.dados->>'sexo' as sexo, extract(year from age(f.data_nascimento))::int as idade,
          p.peso::float8 as peso, p.altura::float8 as altura, p.tribo_id as tribo, p.nucleo_id::text as nucleo from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${edicaoId}`;
        const tribos = (await tx`select id from app.tribo where ativa`).map((x) => x.id as string);
        const separados = (await tx`select ficha_a::text as a, ficha_b::text as b from app.separacao
          where edicao_id = ${edicaoId} and ficha_b is not null`).map((x) => [x.a, x.b] as [string, string]);
        const vetadas: Record<string, string[]> = {};
        for (const v of await tx`select s.ficha_a::text as ficha, l.tribo_id as tribo from app.separacao s
          join app.tribo_lider l on l.servo_id = s.servo_id where s.edicao_id = ${edicaoId}`) (vetadas[v.ficha] ??= []).push(v.tribo);
        const r = sortear({ pessoas: pessoas as never, tribos, separados, vetadas });
        for (const [ficha, tribo] of Object.entries(r.alocacoes))
          n += (await tx`update app.participacao set tribo_id = ${tribo} where edicao_id = ${edicaoId} and pre_ficha_id = ${ficha}`).count;
        sobrou = r.pendentes.length;
      } else if (tipo === "limpar" && dados.has("confirmo")) {
        n = (await tx`update app.participacao set tribo_id = null where edicao_id = ${edicaoId} and tribo_id is not null`).count;
      } else if (tipo === "liberar" || tipo === "recolher") {
        n = (await tx`update app.edicao set fichas_evang_liberadas_em = ${tipo === "liberar" ? new Date() : null} where id = ${edicaoId}`).count;
      } else if (tipo === "mover") {
        n = (await definirTribo(tx, edicaoId, t("ficha"), t("tribo") === "nenhuma" ? null : t("tribo") || null)) ? 1 : 0;
      } else if (tipo === "lider") {
        n = (await tx`insert into app.tribo_lider (acampamento_id, edicao_id, servo_id, tribo_id)
          select ${a}, ${edicaoId}, s.id, ${t("tribo")} from app.servo s join app.setor x on x.id = s.setor_id
          where s.id = ${t("servo")} and s.edicao_id = ${edicaoId} and s.status = 'ATIVO' and x.nome = 'LÍDERES'`).count;
      } else if (tipo === "tirarlider") {
        n = (await tx`delete from app.tribo_lider where servo_id = ${t("servo")} and edicao_id = ${edicaoId}`).count;
      } else if (tipo === "separar") {
        const [alvo, id] = t("alvo").split(":");
        const ficha = t("ficha");
        // o par é gravado sempre na mesma ordem, para não duplicar invertido
        const [x, y] = alvo === "ficha" && BigInt(id) < BigInt(ficha) ? [id, ficha] : [ficha, id];
        n = (await tx`insert into app.separacao (acampamento_id, edicao_id, ficha_a, ficha_b, servo_id)
          values (${a}, ${edicaoId}, ${x}, ${alvo === "ficha" ? y : null}, ${alvo === "lider" ? id : null})`).count;
      } else if (tipo === "desfazer") {
        n = (await tx`delete from app.separacao where id = ${t("id")} and edicao_id = ${edicaoId}`).count;
      }
      if (n) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"tribos." + tipo}, ${tx.json({ edicao: edicaoId, quantidade: n })})`;
      return n > 0 || tipo === "sortear";
    });
  } catch { ok = false; }
  if (t("volta") === "fichas") redirect(`/${slug}/fichas/${edicaoId}?${ok ? "ok=1" : "erro=trava"}#alertas`);
  redirect(`/${slug}/tribos/${edicaoId}${!ok ? "?erro=1" : sobrou ? `?sobrou=${sobrou}` : ""}`);
}
