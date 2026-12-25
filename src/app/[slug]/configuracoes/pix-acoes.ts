"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { lerPix } from "@/lib/pix.mjs";
import { urlPublica } from "@/lib/email.mjs";
import { chamar, integracao, pronta } from "@/lib/whatsapp";
import { lerEnderecoOrkesio, lerInboxId, MENSAGENS, type TipoMensagem } from "@/lib/whatsapp-regras.mjs";

type Campos = Record<string, string | boolean | null>;

export async function acaoPix(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  const a = acampamento.id, t = (k: string) => String(dados.get(k) ?? "").trim();
  const gravar = (campos: Campos) => noContexto(contaId, a, async (tx) => {
    await tx`insert into app.integracao (acampamento_id) values (${a}) on conflict do nothing`;
    await tx`update app.integracao set ${tx(campos)} where acampamento_id = ${a}`;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${a}, ${contaId}, ${"config." + t("acao")}, ${tx.json({ id: a })})`;
  });
  const volta = (msg: string, erro = false): never => redirect(`/${slug}/configuracoes?aba=pix&${erro ? "falha" : "aviso"}=${encodeURIComponent(msg)}`);
  const tipo = t("acao"), c = await integracao(a);

  if (tipo === "pix") {
    const codigo = t("pix");
    const r = codigo ? lerPix(codigo) : null;
    if (r && !r.ok) volta(r.erro, true);
    await gravar({ pix: r?.ok ? r.pix.codigo : null });
    volta(codigo ? "Pix salvo." : "Pix removido.");
  }
  if (tipo === "whatsapp") {
    const url = lerEnderecoOrkesio(t("url")), inbox = lerInboxId(t("inbox"));
    if (!url) volta("Informe o subdomínio da conta na Orkesio (ex.: equipe, de equipe.orkesio.dev).", true);
    if (!inbox) volta("ID da inbox inválido.", true);
    // trocar de conta exige digitar o token de novo: o guardado não vai para outro endereço
    const mudou = c?.wa_url && c.wa_url !== url;
    const token = t("token").slice(0, 500) || (mudou ? null : c?.wa_token ?? null);
    if (!token) volta("Informe o token.", true);
    await gravar({ wa_url: url, wa_inbox: inbox, wa_token: token, wa_ativo: dados.has("ativo") });
    volta("WhatsApp salvo.");
  }
  if (tipo === "testar") {
    if (!pronta(c)) volta("Salve o endereço, o token e a inbox primeiro.", true);
    const r = await chamar(c!, "GET", "/inbox/status");
    if (!r.ok) volta(r.erro, true);
    else if (r.corpo?.status !== "connected") volta("A inbox não está conectada ao WhatsApp. Conecte pelo painel da Orkesio.", true);
    else volta(`Conectado${r.corpo.phone ? ` (${r.corpo.phone})` : ""}.`);
  }
  if (tipo === "ligar_comprovantes") {
    const base = urlPublica();
    if (!pronta(c)) volta("Configure o WhatsApp primeiro.", true);
    if (!base?.startsWith("https://")) volta("Falta o endereço público (https) do sistema, no painel da plataforma: a Orkesio precisa alcançá-lo.", true);
    const s = await chamar(c!, "GET", "/inbox/status");
    if (!s.ok) volta(s.erro, true);
    const numero = String((s as { corpo: any }).corpo?.phone ?? "").replace(/\D/g, "");
    if (!/^55\d{10,11}$/.test(numero)) volta("A inbox ainda não tem um número conectado.", true);
    const pedido = { name: `Acamp Cristo: comprovantes (${slug})`, url: `${base}/api/whatsapp/${slug}`, events: ["message.received"], exclude: ["out", "groups"], retries: 3, enabled: true };
    let r = await chamar(c!, "POST", "/webhooks", pedido);
    // URL já cadastrada: o segredo vem mascarado, então pede um novo
    if (r.ok && r.corpo?.id && !/^whsec_[A-Za-z0-9+/=]{20,}$/.test(r.corpo.secret ?? ""))
      r = await chamar(c!, "PATCH", "/webhooks", { webhook_id: r.corpo.id, ...pedido, rotate_secret: true });
    if (!r.ok) volta(r.erro, true);
    const hook = (r as { corpo: any }).corpo;
    if (!hook?.id || !/^whsec_/.test(hook.secret ?? "")) volta("A Orkesio não devolveu o webhook criado. Tente de novo.", true);
    await gravar({ wa_webhook_id: String(hook.id), wa_segredo: String(hook.secret), wa_numero: numero });
    volta("Recebimento de comprovantes ligado.");
  }
  if (tipo === "desligar_comprovantes") {
    if (pronta(c) && c.wa_webhook_id) await chamar(c, "DELETE", `/webhooks/${encodeURIComponent(c.wa_webhook_id)}`);
    await gravar({ wa_webhook_id: null, wa_segredo: null });
    volta("Desligado. Se o webhook continuar no painel da Orkesio, apague por lá.");
  }
  if (tipo === "modelos") {
    const modelos: Record<string, string> = {};
    for (const k of Object.keys(MENSAGENS) as TipoMensagem[]) {
      const texto = t(k).replace(/\r\n?/g, "\n");
      const estranho = [...texto.matchAll(/\{([^{}\s]*)\}/g)].find((m) => !MENSAGENS[k].campos.includes(m[1]));
      if (estranho || texto.length > 3000) volta(`${MENSAGENS[k].titulo}: ${estranho ? `o campo {${estranho[1]}} não existe nesta mensagem.` : "texto muito longo."}`, true);
      if (texto && texto !== MENSAGENS[k].padrao) modelos[k] = texto;
    }
    await gravar({ modelos: modelos as never });
    volta("Mensagens salvas.");
  }
  volta("Nada a fazer.", true);
}
