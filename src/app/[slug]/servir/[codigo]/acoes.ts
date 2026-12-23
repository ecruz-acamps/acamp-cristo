"use server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { validar } from "@/lib/servir.mjs";

export async function enviar(slug: string, codigo: string, dados: FormData): Promise<{ ok?: boolean; erro?: string; erros?: Record<string, string> }> {
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  const [{ pode }] = await db()`select app.permitir_envio(${`servir:${codigo}:${ip}`}, 200) as pode`;
  if (!pode) return { erro: "Muitas tentativas. Aguarde um pouco." };
  const [{ info }] = await db()`select app.servir_publico(${slug}, ${codigo}) as info`;
  if (!info?.aberto) return { erro: "As inscrições estão encerradas." };
  const v = validar(info.perguntas, (k) => dados.getAll(k));
  if (Object.keys(v.erros).length) return { erro: "Confira os campos marcados.", erros: v.erros };
  const [{ r }] = await db()`select app.servir_enviar(${slug}, ${codigo}, ${v.nome}, ${v.cpf}, ${db().json(v.dados as never)}) as r`;
  if (r === "ok") return { ok: true };
  if (r.startsWith("pos:")) return { erro: `Você fez o ${r.slice(4)}, que ainda não foi encerrado. A inscrição para servir abre depois do encerramento.` };
  return { erro: "As inscrições estão encerradas." };
}
