"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { sortear, sugerir } from "@/lib/evang-dados";
import { pode } from "@/lib/permissoes.mjs";
import { normalizarCidade } from "@/lib/evangelizacao.mjs";
import padrao from "@/lib/cidades-sc.json";

export async function acao(slug: string, edicao: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "quadrante.editar");
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "").trim();
  const tipo = t("acao"), id = t("id"), equipe = t("equipe") || null;
  const aviso = await noContexto(contaId, a, async (tx) => {
    const [e] = await tx`select encerrada_em, evang_fechada from app.edicao where id = ${edicao} for update`;
    if (!e || e.encerrada_em) return "A edição está encerrada.";
    if (tipo === "reabrir" || tipo === "fechar") {
      if (tipo === "reabrir" && !pode(permissoes, "*")) return "Só o administrador reabre a distribuição.";
      await tx`update app.edicao set evang_fechada = ${tipo === "fechar"} where id = ${edicao}`;
    } else if (e.evang_fechada) return "A distribuição está fechada.";
    else if (tipo === "sugerir") await sugerir(tx, a, edicao);
    else if (tipo === "sortear") await sortear(tx, edicao);
    else if (tipo === "desfazer") {
      for (const c of await tx`select id from app.evang_casas(${edicao})`) await tx`select app.evang_casa(${edicao}, ${c.id}, null, false)`;
      await tx`delete from app.equipe_evang where edicao_id = ${edicao}`;
    } else if (tipo === "criar") {
      const [{ n }] = await tx`select count(*)::int as n from app.equipe_evang where edicao_id = ${edicao}`;
      await tx`insert into app.equipe_evang (acampamento_id, edicao_id, nome, manual) values (${a}, ${edicao}, ${"Equipe " + (n + 1)}, true)`;
    } else if (tipo === "apagar") await tx`delete from app.equipe_evang where id = ${id} and edicao_id = ${edicao}`;
    else if (tipo === "carro") await tx`update app.servo set tem_carro = ${t("carro") === "1"} where id = ${id} and edicao_id = ${edicao}`;
    else if (tipo === "membro") {
      if (equipe && !(await tx`select 1 from app.equipe_evang where id = ${equipe} and edicao_id = ${edicao}`).length) return "Equipe inválida.";
      // mexer à mão trava as equipes envolvidas: "Sugerir equipes" não as refaz
      const [s] = await tx`select equipe_id from app.servo where id = ${id} and edicao_id = ${edicao}`;
      if (!s) return "Servo não encontrado.";
      await tx`update app.servo set equipe_id = ${equipe} where id = ${id}`;
      for (const q of [s.equipe_id, equipe]) if (q) await tx`update app.equipe_evang set manual = true where id = ${q}`;
    } else if (tipo === "casa") await tx`select app.evang_casa(${edicao}, ${id}, ${equipe}, true)`;
    else return "Ação desconhecida.";
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${a}, ${contaId}, ${"evangelizacao." + tipo}, ${tx.json({ edicao })})`;
    return "";
  });
  redirect(`/${slug}/evangelizacao/${edicao}${aviso ? "?aviso=" + encodeURIComponent(aviso) : ""}`);
}

export async function acaoCidade(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "quadrante.editar");
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "").trim();
  const tipo = t("acao"), id = t("id");
  let aviso = "";
  let destino = id;
  await noContexto(contaId, a, async (tx) => {
    if (tipo === "carregar") {
      const ids = new Map<string, string>();
      for (const nome of padrao.cidades) {
        await tx`insert into app.cidade (acampamento_id, nome, apelidos) values (${a}, ${nome}, ${(padrao.apelidos as Record<string, string[]>)[nome] ?? []})
          on conflict (acampamento_id, nome) do nothing`;
      }
      for (const c of await tx`select id, nome from app.cidade`) ids.set(c.nome, c.id);
      const viz = new Map<string, Set<string>>();
      for (const [x, y] of padrao.pares) {
        const i = ids.get(x), j = ids.get(y);
        if (!i || !j) continue;
        for (const [p, q] of [[i, j], [j, i]]) viz.set(p, (viz.get(p) ?? new Set()).add(q));
      }
      // soma às vizinhas que já existem, sem apagar o que foi ajustado à mão
      for (const [c, v] of viz) await tx`update app.cidade set vizinhas = array(select distinct x from unnest(vizinhas || ${[...v]}::uuid[]) x) where id = ${c}`;
    } else if (tipo === "nova") {
      const nome = t("nome").slice(0, 80);
      if (!normalizarCidade(nome)) return;
      const [c] = await tx`insert into app.cidade (acampamento_id, nome) values (${a}, ${nome}) on conflict (acampamento_id, nome) do update set nome = excluded.nome returning id`;
      destino = c.id;
    } else if (tipo === "apelido") {
      const texto = t("texto").slice(0, 80);
      if (!normalizarCidade(texto) || !t("cidade")) { aviso = "Escolha a cidade."; return; }
      await tx`update app.cidade set apelidos = array_append(apelidos, ${texto}) where id = ${t("cidade")} and not ${texto} = any(apelidos)`;
    } else if (tipo === "salvar") {
      const apelidos = String(dados.get("apelidos") ?? "").split("\n").map((x) => x.trim().slice(0, 80)).filter(Boolean);
      const vizinhas = dados.getAll("vizinhas").map(String).filter((v) => v !== id && /^[0-9a-f-]{36}$/.test(v));
      if (!(await tx`update app.cidade set apelidos = ${apelidos}, vizinhas = ${vizinhas}::uuid[] where id = ${id}`).count) return;
      // a vizinhança vale nos dois sentidos
      await tx`update app.cidade set vizinhas = array_remove(vizinhas, ${id}::uuid) where id <> ${id} and not id = any(${vizinhas}::uuid[])`;
      await tx`update app.cidade set vizinhas = array_append(vizinhas, ${id}::uuid) where id = any(${vizinhas}::uuid[]) and not ${id}::uuid = any(vizinhas)`;
    }
  });
  const volta = t("volta");
  if (tipo === "apelido" && /^[0-9a-f-]{36}$/.test(volta)) redirect(`/${slug}/evangelizacao/${volta}${aviso ? "?aviso=" + encodeURIComponent(aviso) : ""}`);
  redirect(`/${slug}/evangelizacao/cidades${/^[0-9a-f-]{36}$/.test(destino) ? "?c=" + destino : ""}`);
}
