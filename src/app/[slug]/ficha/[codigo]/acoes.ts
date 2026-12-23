"use server";
import { headers } from "next/headers";
import { after } from "next/server";
import { avisar } from "@/lib/whatsapp";
import { db } from "@/lib/db";
import { validar, normalizarSenha, SELFIE_MAX } from "@/lib/ficha-online.mjs";

export type Aberta = { status: string; dados: Record<string, unknown> | null; motivo: string | null; selfie: boolean };

async function limite(codigo: string, numero: number) {
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  const [{ a }] = await db()`select app.permitir_envio(${`ficha-ip:${codigo}:${ip}`}, 300) as a`;
  const [{ b }] = await db()`select app.permitir_envio(${`ficha-num:${codigo}:${numero}`}, 20) as b`;
  return a && b;
}

export async function abrir(slug: string, codigo: string, numero: string, senha: string): Promise<{ ficha?: Aberta; erro?: string }> {
  const n = Number(numero.replace(/\D/g, "").slice(0, 4));
  if (!(await limite(codigo, n))) return { erro: "Muitas tentativas. Aguarde um pouco ou fale com o seu núcleo." };
  const [{ r }] = await db()`select app.ficha_abrir(${slug}, ${codigo}, ${n}, ${normalizarSenha(senha)}) as r`;
  if (!r) return { erro: "Número ou contra-senha não confere. Confira o cartão que o núcleo entregou." };
  if (r.status === "APROVADA") return { erro: "Esta ficha já foi aprovada pelo seu núcleo. Para mudar algo, fale com ele." };
  return { ficha: r as Aberta };
}

export async function enviar(slug: string, codigo: string, dados: FormData): Promise<{ ok?: boolean; erro?: string; erros?: Record<string, string> }> {
  const entrada = Object.fromEntries([...dados].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const n = Number(String(entrada.numero).replace(/\D/g, "").slice(0, 4));
  if (!(await limite(codigo, n))) return { erro: "Muitas tentativas. Aguarde um pouco." };
  const [{ info }] = await db()`select app.ficha_publica(${slug}, ${codigo}) as info`;
  if (!info?.aberta) return { erro: "A ficha online está fechada." };
  const { dados: d, erros } = validar(entrada, info.termos.length);
  let foto: Buffer | null = null;
  const arquivo = dados.get("selfie");
  if (arquivo instanceof File && arquivo.size) {
    const bytes = arquivo.size <= SELFIE_MAX ? Buffer.from(await arquivo.arrayBuffer()) : null;
    if (bytes && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) foto = bytes;
    else erros.selfie = "Não consegui ler a foto. Tire outra.";
  }
  if (Object.keys(erros).length) return { erro: "Confira os campos marcados.", erros };
  const chave = [slug, codigo, n, normalizarSenha(entrada.senha)] as const;
  const [{ antes }] = await db()`select app.ficha_abrir(${chave[0]}, ${chave[1]}, ${chave[2]}, ${chave[3]}) as antes`;
  const [{ r }] = await db()`select app.ficha_enviar(${slug}, ${codigo}, ${n}, ${normalizarSenha(entrada.senha)},
    ${db().json(d as never)}, ${foto}) as r`;
  if (r === "ok") {
    // avisa o núcleo na primeira vez e quando volta corrigida; reenvios antes da conferência não repetem
    if (antes?.status !== "ENVIADA") {
      const [camp] = await db()`select * from app.publico(${slug})`;
      const [{ id }] = await db()`select app.ficha_achar(${chave[0]}, ${chave[1]}, ${chave[2]}, ${chave[3]}) as id`;
      after(() => avisar({ id: camp.id, nome: camp.nome, slug }, id, antes?.status === "DEVOLVIDA" ? "corrigida" : "preenchida"));
    }
    return { ok: true };
  }
  if (r === "selfie") return { erro: "Envie a sua selfie.", erros: { selfie: "Envie a sua selfie." } };
  if (r === "cpf") return { erro: "Este CPF já está em outra ficha deste acampamento. Fale com o seu núcleo.", erros: { cpf: "CPF já usado." } };
  return { erro: r === "aprovada" ? "Esta ficha já foi aprovada." : "A ficha online está fechada." };
}
