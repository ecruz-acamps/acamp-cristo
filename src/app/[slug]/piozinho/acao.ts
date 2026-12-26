"use server";
import { exigirAcesso } from "@/lib/auth";
import { db, noContexto } from "@/lib/db";
import { consultar, escolher, mascarar, vocabulario, type Resposta } from "@/lib/piozinho.mjs";

const aviso = (linha: string): Resposta => ({ titulo: "São Piozinho", linhas: [linha] });

export async function perguntar(slug: string, pergunta: string): Promise<Resposta> {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "assistente.usar");
  const texto = String(pergunta ?? "").trim().slice(0, 300);
  if (!texto) return aviso("Escreva a sua pergunta.");
  if (!process.env.GEMINI_API_KEY) return aviso("O assistente ainda não foi ligado.");
  const [{ pode }] = await db()`select app.permitir_envio(${"piozinho:" + contaId}, 60) as pode`;
  if (!pode) return aviso("Muitas perguntas em pouco tempo. Tente de novo mais tarde.");
  const v = await noContexto(contaId, acampamento.id, (tx) => vocabulario(tx));
  const { texto: semNomes, mapa } = mascarar(texto, v.nomes, v.rotulos);
  try {
    const escolha = await escolher(semNomes); // fora da transação: não segura o banco esperando a internet
    return await noContexto(contaId, acampamento.id, (tx) => consultar(tx, permissoes, escolha.nome, escolha.args, mapa));
  } catch (e) {
    console.error("São Piozinho:", (e as Error).message);
    const s = (e as { status?: number }).status;
    return aviso(s === 429 ? "O limite gratuito do Gemini acabou por agora. Tente mais tarde."
      : s === 400 || s === 401 || s === 403 ? "O Gemini recusou a chave. Avise o administrador da plataforma."
      : "Não consegui responder agora. Tente de novo.");
  }
}
