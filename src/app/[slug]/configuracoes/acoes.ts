"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

const inteiro = (v: string, min: number, max: number) => {
  const n = Number(v);
  if (!v || !Number.isInteger(n) || n < min || n > max) throw new Error("número inválido");
  return n;
};
const obrigatorio = (v: string, max = 80) => {
  if (!v || v.length > max) throw new Error("texto inválido");
  return v;
};

export async function acao(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  const t = (k: string) => String(dados.get(k) ?? "").trim();
  const a = acampamento.id, tipo = t("acao");
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      let n = 0;
      if (tipo === "ocultar" || tipo === "mostrar") {
        n = (await tx`update app.pessoa set ocultar_export = ${tipo === "ocultar"} where id = ${t("id")}`).count;
      } else if (tipo === "geral") {
        n = (await tx`update app.acampamento set nome = ${obrigatorio(t("nome"), 120)},
          recusas_para_fim = ${inteiro(t("recusas"), 1, 20)}, preferencia_edicoes = ${inteiro(t("preferencia"), 0, 10)},
          casais_exige_campista = ${dados.has("campista")}, casais_exige_senior = ${dados.has("senior")},
          casais_exige_certidao = ${dados.has("certidao")}, conta_obrigatoria = ${dados.has("conta_obrigatoria")},
          cadastro_equipe = ${dados.has("cadastro_equipe")}, avisos_status = ${dados.has("avisos_status")},
          impressao_titulo = ${t("impressao_titulo").slice(0, 80) || null}, impressao_subtitulo = ${t("impressao_subtitulo").slice(0, 120) || null},
          impressao_direita = ${t("impressao_direita").slice(0, 120) || null} where id = ${a}`).count;
      } else if (tipo === "termos_ficha") {
        const termos = t("termos").replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
        if (!termos.length) return false;
        n = (await tx`update app.acampamento set termos_ficha = ${tx.json(termos)} where id = ${a}`).count;
      } else if (tipo === "pergunta") {
        const escolha = t("tipo").startsWith("ESCOLHA");
        const opcoes = escolha ? [...new Set(String(dados.get("opcoes") ?? "").split("\n").map((x) => x.trim().slice(0, 200)).filter(Boolean))] : [];
        if (!t("titulo") || (escolha && !opcoes.length && !dados.has("permiteOutra"))) return false;
        const q = { ordem: Number(t("ordem")) || 100, titulo: t("titulo").slice(0, 200), tipo: t("tipo"), obrigatoria: dados.has("obrigatoria"),
          permite_outra: escolha && dados.has("permiteOutra"), ativa: dados.has("ativa") };
        n = t("id")
          ? (await tx`update app.pergunta_servir set ${tx(q)}, opcoes = ${tx.json(opcoes)} where id = ${t("id")}`).count
          : (await tx`insert into app.pergunta_servir (acampamento_id, ordem, titulo, tipo, obrigatoria, permite_outra, ativa, opcoes)
              values (${a}, ${q.ordem}, ${q.titulo}, ${q.tipo}, ${q.obrigatoria}, ${q.permite_outra}, ${q.ativa}, ${tx.json(opcoes)})`).count;
      } else if (tipo === "termos") {
        // um termo por parágrafo (separados por linha em branco)
        const termos = t("termos").replace(/\r/g, "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
        if (!termos.length) return false;
        n = (await tx`update app.acampamento set termos = ${tx.json(termos)} where id = ${a}`).count;
      } else if (tipo === "modalidade" || tipo === "novamodalidade") {
        const rotulo = obrigatorio(t("rotulo"), 40), min = inteiro(t("min"), 0, 200), max = inteiro(t("max"), min, 200);
        const sexo = ["masculino", "feminino"].includes(t("sexo")) ? t("sexo") : null;
        const ordem = inteiro(t("ordem") || "50", 0, 999);
        if (tipo === "modalidade") {
          n = (await tx`update app.modalidade set rotulo = ${rotulo}, idade_min = ${min}, idade_max = ${max}, ordem = ${ordem},
            sexo = ${sexo}, ativa = ${dados.has("ativa")} where valor = ${t("valor")}`).count;
        } else {
          const valor = rotulo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          n = (await tx`insert into app.modalidade (acampamento_id, valor, rotulo, regra, idade_min, idade_max, ordem, ativa, sexo)
            values (${a}, ${obrigatorio(valor)}, ${rotulo}, 'idade', ${min}, ${max}, ${ordem}, true, ${sexo})`).count;
        }
      } else if (tipo === "tribo") {
        n = (await tx`update app.tribo set nome = ${obrigatorio(t("nome"), 40)}, cor = ${t("cor").toLowerCase()},
          ativa = ${dados.has("ativa")} where id = ${t("id")}`).count;
      } else if (tipo === "novatribo") {
        n = (await tx`insert into app.tribo (acampamento_id, nome, cor) values (${a}, ${obrigatorio(t("nome"), 40)}, ${t("cor").toLowerCase()})`).count;
      } else if (tipo === "apagartribo") {
        n = (await tx`delete from app.tribo where id = ${t("id")}`).count;
      } else if (tipo === "setor") {
        const nome = t("nome") ? obrigatorio(t("nome").toUpperCase()) : null; // protegidos não enviam nome
        n = (await tx`update app.setor set nome = coalesce(${nome}, nome), ordem = ${inteiro(t("ordem"), 0, 999)} where id = ${t("id")}`).count;
      } else if (tipo === "novosetor") {
        n = (await tx`insert into app.setor (acampamento_id, nome) values (${a}, ${obrigatorio(t("nome").toUpperCase())})`).count;
      } else if (tipo === "apagarsetor") {
        n = (await tx`delete from app.setor where id = ${t("id")}`).count;
      }
      if (n) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"config." + tipo}, ${tx.json({ id: t("id") || t("valor") || null })})`;
      return n > 0;
    });
  } catch { ok = false; }
  const tipoEnviado = String(dados.get("acao") ?? "");
  const aba = ({ termos: "termos", termos_ficha: "termos", pergunta: "perguntas", modalidade: "modalidades", novamodalidade: "modalidades",
    tribo: "tribos", novatribo: "tribos", apagartribo: "tribos", setor: "setores", novosetor: "setores", apagarsetor: "setores", ocultar: "exportacao", mostrar: "exportacao" } as Record<string, string>)[tipoEnviado] ?? "geral";
  redirect(`/${slug}/configuracoes?aba=${aba}&${ok ? "ok=1" : "erro=1"}`);
}
