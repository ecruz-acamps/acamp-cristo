"use server";
import { headers } from "next/headers";
import { db } from "./db";
import { buscarCepServicos, cepDeTexto } from "./cep.mjs";

/** Consulta de CEP feita pelo servidor, com limite por origem (usada também no formulário público). */
export async function buscarCep(texto: string) {
  const cep = cepDeTexto(String(texto).slice(0, 20));
  if (!cep) return { tipo: "invalido" as const };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const [r] = await db()`select app.permitir_envio(${"cep:" + ip}, ${60}) as ok`;
  return r.ok ? await buscarCepServicos(cep) : { tipo: "falhou" as const };
}
