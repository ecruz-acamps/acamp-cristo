import "server-only";
import { db } from "./db";
import { urlPublica } from "./email.mjs";
import { aplicarModelo, erroDaOrkesio, modeloDe, nnn, numeroWhatsapp, type TipoMensagem } from "./whatsapp-regras.mjs";

export type Integracao = { pix: string | null; wa_url: string | null; wa_token: string | null; wa_inbox: string | null; wa_ativo: boolean;
  wa_numero: string | null; wa_webhook_id: string | null; wa_segredo: string | null; modelos: Record<string, string> };

export async function integracao(acamp: string): Promise<Integracao | null> {
  const [r] = await db()`select * from app.integracao_de(${acamp})`;
  return (r as Integracao) ?? null;
}
export const pronta = (c: Integracao | null): c is Integracao => !!(c?.wa_url && c.wa_token && c.wa_inbox);

export async function chamar(c: Integracao, metodo: string, rota: string, corpo?: unknown): Promise<{ ok: true; corpo: any } | { ok: false; erro: string }> {
  // ORKESIO_TESTE: só para os testes apontarem para um servidor falso
  const base = process.env.ORKESIO_TESTE || c.wa_url;
  try {
    const r = await fetch(`${base}${rota}`, { method: metodo, signal: AbortSignal.timeout(20_000), cache: "no-store", redirect: "error",
      headers: { token: c.wa_token!, inboxid: c.wa_inbox!, accept: "application/json", ...(corpo ? { "content-type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined });
    const json = await r.json().catch(() => null);
    return r.ok ? { ok: true, corpo: json } : { ok: false, erro: erroDaOrkesio(r.status, json) };
  } catch (e) {
    return { ok: false, erro: `Não foi possível falar com a Orkesio (${(e as Error).name === "TimeoutError" ? "demorou demais" : "confira o endereço e a internet do servidor"}).` };
  }
}

export async function enviarTexto(c: Integracao, numero: string, texto: string) {
  const r = await chamar(c, "POST", "/messages", { to: numero, type: "text", text: texto, options: { async: false } });
  return r.ok && String(r.corpo?.status).toLowerCase() === "failed" ? { ok: false as const, erro: "A Orkesio não conseguiu entregar." } : r;
}

/** Avisa a pessoa (aprovada, devolvida) ou o núcleo (preenchida, corrigida). Nunca lança: a ação principal já deu certo. */
export async function avisar(acamp: { id: string; nome: string; slug: string }, ficha: string, tipo: TipoMensagem) {
  try {
    const c = await integracao(acamp.id);
    if (!c?.wa_ativo || !pronta(c)) return;
    const [f] = await db()`select * from app.wa_ficha(${acamp.id}, ${ficha})`;
    if (!f) return;
    const paraNucleo = tipo === "preenchida" || tipo === "corrigida";
    const celulares: string[] = paraNucleo
      ? (await db()`select celular from app.wa_coordenadores(${acamp.id}, ${ficha})`).map((x) => x.celular as string)
      : [f.celular];
    const [pub] = tipo === "devolucao" ? await db()`select ficha_codigo as codigo from app.edicao_link(${acamp.id}, ${f.edicao_id})` : [];
    const base = urlPublica() ?? "";
    const texto = aplicarModelo(modeloDe(c.modelos, tipo), {
      nome: f.nome, primeiro_nome: String(f.nome ?? "").trim().split(/\s+/)[0], missao: f.edicao, acampamento: acamp.nome,
      motivo: f.motivo ?? "", numero: nnn(f.numero), nucleo: f.nucleo,
      link: paraNucleo ? `${base}/${acamp.slug}/fichas-online/${f.edicao_id}/${ficha}` : pub ? `${base}/${acamp.slug}/ficha/${pub.codigo}` : base,
    });
    for (const celular of celulares) {
      const numero = numeroWhatsapp(celular);
      if (!numero) continue;
      const r = await enviarTexto(c, numero, texto);
      await db()`select app.wa_registrar(${acamp.id}, ${r.ok ? "whatsapp.enviado" : "whatsapp.falhou"},
        ${db().json({ ficha_online: ficha, texto: r.ok ? tipo : `${tipo}: ${r.erro}` })})`;
    }
  } catch (e) {
    console.warn("[whatsapp] aviso não enviado:", (e as Error).message);
  }
}

/** Manda o link de acompanhamento ao telefone da pré-ficha. Sem URL_PUBLICA o link não abriria, então não envia. */
export async function avisarPreFicha(acamp: { id: string; nome: string }, telefone: string, caminho: string) {
  try {
    const c = await integracao(acamp.id), base = urlPublica(), numero = numeroWhatsapp(telefone);
    if (!base || !numero || !c?.wa_ativo || !pronta(c)) return;
    // o formulário é aberto: no máximo 2 mensagens por hora para o mesmo número
    const [{ pode }] = await db()`select app.permitir_envio(${`wa-acomp:${acamp.id}:${numero}`}, 2) as pode`;
    if (!pode) return;
    const texto = aplicarModelo(modeloDe(c.modelos, "acompanhamento"), { acampamento: acamp.nome, link: `${base}${caminho}` });
    const r = await enviarTexto(c, numero, texto);
    await db()`select app.wa_registrar(${acamp.id}, ${r.ok ? "whatsapp.enviado" : "whatsapp.falhou"},
      ${db().json({ texto: r.ok ? "acompanhamento" : `acompanhamento: ${r.erro}` })})`;
  } catch (e) {
    console.warn("[whatsapp] link de acompanhamento não enviado:", (e as Error).message);
  }
}
