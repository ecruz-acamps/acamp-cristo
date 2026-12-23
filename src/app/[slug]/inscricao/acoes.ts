"use server";
import { headers } from "next/headers";
import { db, noContexto } from "@/lib/db";
import { novoCodigo } from "@/lib/link";
import { validar, type Modalidade } from "@/lib/prefichas.mjs";

export type Estado = { vez: number; ok?: boolean; link?: string; aviso?: string; erros?: Record<string, string>; valores?: Record<string, string> };

export async function enviar(slug: string, anterior: Estado, dados: FormData): Promise<Estado> {
  const entrada = Object.fromEntries([...dados].map(([k, v]) => [k, String(v)]));
  const volta = (x: Partial<Estado>): Estado => ({ vez: anterior.vez + 1, valores: entrada, ...x });
  if (entrada.website) return { vez: anterior.vez + 1, ok: true }; // campo isca
  const [camp] = await db()`select * from app.publico(${slug})`;
  if (!camp) return volta({ aviso: "Acampamento não encontrado." });

  return noContexto("", camp.id, async (tx) => {
    const modalidades = await tx<Modalidade[]>`select * from app.modalidade where ativa order by ordem`;
    const [{ termos }] = await tx`select termos from app.acampamento`;
    const { valores, erros } = validar(entrada, modalidades, termos.length);
    if (Object.keys(erros).length) return volta({ erros, aviso: "Confira os campos marcados." });

    const h = await headers(); // atrás do cloudflared, o IP real vem neste cabeçalho
    const ip = h.get("cf-connecting-ip") ?? "local";
    const [{ pode }] = await tx`select app.permitir_envio(${camp.id + ":" + ip}, 20) as pode`;
    if (!pode) return volta({ aviso: "Muitos envios. Tente novamente mais tarde." });

    // trava por pessoa: dois envios simultâneos não duplicam
    await tx`select pg_advisory_xact_lock(hashtext(${camp.id + valores.nome_completo.toLowerCase() + valores.data_nascimento}))`;
    const [ja] = await tx`select 1 from app.pre_ficha where lower(nome_completo) = lower(${valores.nome_completo})
      and data_nascimento = ${valores.data_nascimento} and status in ('aguardando','em_contato')`;
    if (ja) return volta({ aviso: "Já existe uma pré-ficha na fila com este nome e data de nascimento. Fale com a coordenação." });

    const { nome_completo, data_nascimento, telefone, email, cidade, uf, modalidade, ...resto } = valores;
    const { codigo, hash } = novoCodigo();
    await tx`insert into app.pre_ficha
      (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos, acesso_hash)
      values (${camp.id}, ${modalidade}, ${nome_completo}, ${data_nascimento}, ${telefone}, ${email}, ${cidade}, ${uf},
              ${tx.json(resto)}, ${tx.json(termos)}, ${hash})`;
    return { vez: anterior.vez + 1, ok: true, link: `/${slug}/acompanhar/${codigo}` };
  });
}
