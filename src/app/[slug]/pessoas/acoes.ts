"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

const CAMPOS = ["celular", "cpf", "email", "cidade", "bairro", "endereco", "paroquia", "nascimento"] as const;

export async function salvar(slug: string, id: string | null, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  const t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 200);
  const a = acampamento.id;
  let destino = `/${slug}/pessoas${id ? `/${id}` : ""}?erro=1`;
  try {
    const nome = t("nome").replace(/\s+/g, " ");
    if (nome.length < 3) throw new Error("nome curto");
    const campos = {
      ...Object.fromEntries(CAMPOS.map((c) => [c, t(c) || null])), nome,
      sexo: ["masculino", "feminino"].includes(t("sexo")) ? t("sexo") : null,
      camiseta: t("camiseta") || null,
    };
    destino = await noContexto(contaId, a, async (tx) => {
      if (!id && !dados.has("homonimo")) {
        const [ja] = await tx`select id from app.pessoa where lower(nome) = lower(${nome}) limit 1`;
        if (ja) return `/${slug}/pessoas/${ja.id}?existe=1`;
      }
      const [p] = id
        ? await tx`update app.pessoa set ${tx(campos)} where id = ${id} returning id`
        : await tx`insert into app.pessoa ${tx({ ...campos, acampamento_id: a })} returning id`;
      if (!p) throw new Error("não encontrada");
      await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${id ? "pessoa.editar" : "pessoa.criar"}, ${tx.json({ pessoa: p.id })})`;
      return `/${slug}/pessoas/${p.id}?ok=1`;
    });
  } catch { /* destino já aponta para o erro */ }
  redirect(destino);
}

export async function bloquear(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const motivo = String(dados.get("motivo") ?? "").trim().slice(0, 500), bloquear = dados.get("acao") === "bloquear";
  const a = acampamento.id;
  let ok = false;
  if (!bloquear || motivo) {
    try {
      ok = await noContexto(contaId, a, async (tx) => {
        const r = await tx`update app.pessoa set bloqueada_em = ${bloquear ? new Date() : null},
          bloqueio_motivo = ${bloquear ? motivo : null} where id = ${id}`;
        if (r.count) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
          values (${a}, ${contaId}, ${bloquear ? "pessoa.bloquear" : "pessoa.desbloquear"}, ${tx.json({ pessoa: id })})`;
        return r.count > 0;
      });
    } catch { ok = false; }
  }
  redirect(`/${slug}/pessoas/${id}?${ok ? "ok=1" : "erro=1"}`);
}

export async function geladeira(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const t = (k: string) => String(dados.get(k) ?? "").trim().replace(/\s+/g, " ");
  const a = acampamento.id, tirar = t("acao") === "tirar";
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      const r = tirar
        ? await tx`update app.geladeira set retirada_em = now() where pessoa_id = ${id} and retirada_em is null`
        : await tx`insert into app.geladeira (acampamento_id, pessoa_id, ate, motivo, solicitado_por)
            select ${a}, ${id}, ${t("ate")}::date, ${t("motivo").slice(0, 1000)}, ${t("solicitado").slice(0, 150)}
            where ${t("ate")}::date >= app.hoje()`;
      if (r.count) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${tirar ? "geladeira.tirar" : "geladeira.colocar"}, ${tx.json({ pessoa: id })})`;
      return r.count > 0;
    });
  } catch { ok = false; }
  redirect(`/${slug}/pessoas/${id}?${ok ? "ok=1" : "erro=1"}`);
}
