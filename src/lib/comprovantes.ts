import "server-only";
import { db } from "./db";
import { chamar, enviarTexto, pronta, type Integracao } from "./whatsapp";
import { celularesPossiveis, ehArquivo, escolherFicha, nnn, numeroInformado, TAMANHO_MAXIMO_COMPROVANTE as MAXIMO, telefoneDoRemetente, tipoDoArquivo } from "./whatsapp-regras.mjs";

type Mensagem = { id?: string; chat_id?: string; author?: { phone?: string; name?: string }; direction?: string; type?: string; text?: string; mime_type?: string; size?: number };
export type Evento = { type?: string; inbox?: { id?: string }; data?: { message?: Mensagem; chat?: { type?: string } } };
type Ficha = { id: string; numero: number; edicao: string; celular: string };

const RECEBI = "Recebemos o seu comprovante! 🙏";
const GRANDE = "Recebemos o arquivo, mas ele é grande demais. Mande uma foto ou o PDF do comprovante do banco.";

async function baixar(c: Integracao, id: string) {
  const r = await chamar(c, "POST", "/messages/media", { message_id: id });
  if (!r.ok) return null;
  const url = String(r.corpo?.url ?? "");
  if (!url.startsWith("https://") && !(process.env.ORKESIO_TESTE && url.startsWith(process.env.ORKESIO_TESTE))) return null;
  const a = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
  if (!a.ok || Number(a.headers.get("content-length") ?? 0) > MAXIMO) return null;
  const dados = Buffer.from(await a.arrayBuffer());
  const tipo = dados.length <= MAXIMO ? tipoDoArquivo(dados) : null;
  return tipo ? { dados, tipo } : null;
}

/** Chamado depois de responder 200 (a assinatura já foi conferida). Nunca lança. */
export async function processarEvento(acamp: string, c: Integracao, ev: Evento) {
  try {
    if (ev.type !== "message.received" || !pronta(c) || ev.inbox?.id !== c.wa_inbox) return;
    const m = ev.data?.message;
    if (!m?.id || m.direction !== "in" || (ev.data?.chat?.type && ev.data.chat.type !== "direct")) return;
    const fone = telefoneDoRemetente(m);
    if (!fone) return;
    const celulares = celularesPossiveis(fone);
    const responder = (t: string) => enviarTexto(c, fone, t);
    const peloNumero = async (n: number) =>
      escolherFicha([...await db()<Ficha[]>`select * from app.comp_fichas(${acamp}, ${n}, ${celulares})`], m.text ?? "", celulares);
    const n = numeroInformado(m.text);

    if (ehArquivo(m.type, m.mime_type)) {
      const [{ ja }] = await db()`select app.comp_existe(${acamp}, ${m.id}) as ja`;
      if (ja) return; // entrega repetida
      const [{ pode }] = await db()`select app.permitir_envio(${`comp:${acamp}:${fone}`}, 10) as pode`;
      if (!pode) return;
      const arq = (m.size ?? 0) <= MAXIMO ? await baixar(c, m.id) : null;
      if (!arq) return void (await responder((m.size ?? 0) > MAXIMO ? GRANDE : "Não consegui abrir esse arquivo. Mande uma foto ou o PDF do comprovante."));
      let ficha: { id: string; numero: number; edicao: string } | null = n ? await peloNumero(n) : null;
      let como = ficha ? "nº na legenda" : "";
      if (!ficha) {
        [ficha = null] = await db()<Ficha[]>`select * from app.comp_contexto(${acamp}, ${fone})`;
        if (ficha) como = "nº informado na conversa";
      }
      let varias: Ficha[] = [];
      if (!ficha) {
        const doCelular = [...await db()<Ficha[]>`select * from app.comp_fichas(${acamp}, null, ${celulares})`];
        if (doCelular.length === 1) [ficha, como] = [doCelular[0], "celular da ficha"];
        else varias = doCelular;
      }
      const [{ novo }] = await db()`select app.comp_gravar(${acamp}, ${ficha?.id ?? null}, ${fone}, ${m.author?.name?.slice(0, 100) ?? null},
        ${m.id}, ${arq.tipo}, ${m.text?.slice(0, 500) ?? null}, ${arq.dados}, ${como || null}) as novo`;
      if (!novo) return;
      await responder(ficha ? `Recebemos o seu comprovante da ficha nº *${nnn(ficha.numero)}* (${ficha.edicao}). Obrigado! 🙏\n\nA equipe ainda confere o pagamento no extrato.`
        : varias.length ? `${RECEBI} Este celular está em mais de uma ficha (${varias.map((f) => `nº ${nnn(f.numero)}`).join(", ")}): responda com o *número da ficha* deste comprovante.`
        : `${RECEBI} Não achamos uma ficha com este celular: responda com o *número da ficha* (ex.: ficha 12).`);
    } else if (m.type === "text" && n) {
      const ficha = await peloNumero(n);
      const [r] = await db()`select * from app.comp_informar(${acamp}, ${fone}, ${ficha?.id ?? null})`;
      if (!r.pendentes) return; // ainda não mandou o arquivo: o número fica guardado
      await responder(ficha ? `Pronto: o comprovante foi colocado na ficha nº *${nnn(ficha.numero)}* (${ficha.edicao}). Obrigado! 🙏`
        : `Não achamos a ficha nº ${n} entre as preenchidas. Confira o número no cartão ou fale com o seu núcleo.`);
    }
  } catch (e) {
    console.warn("[comprovantes] evento não processado:", (e as Error).message);
  }
}
