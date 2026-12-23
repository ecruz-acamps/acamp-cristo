"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";

export async function inscrever(slug: string, codigo: string, dados: FormData) {
  const servo = String(dados.get("servo") ?? ""), hora = Number(dados.get("hora") || NaN);
  const base = `/${encodeURIComponent(slug)}/cerco/${encodeURIComponent(codigo)}`;
  if (!/^[0-9a-f-]{36}$/.test(servo) || !Number.isInteger(hora)) redirect(`${base}?r=invalido`);
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  const [{ pode }] = await db()`select app.permitir_envio(${"cerco:" + codigo + ":" + ip}, 200) as pode`;
  if (!pode) redirect(`${base}?r=muitas`);
  const [{ r }] = await db()`select app.cerco_inscrever(${slug}, ${codigo}, ${servo}, ${hora}) as r`;
  redirect(`${base}?r=${r}${r === "ok" ? `&s=${servo}` : ""}`);
}
