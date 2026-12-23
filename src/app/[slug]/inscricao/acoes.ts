"use server";
import { headers } from "next/headers";
import { eu } from "@/lib/participante";
import { after } from "next/server";
import { avisarPreFicha } from "@/lib/whatsapp";
import { db, noContexto } from "@/lib/db";
import { novoCodigo } from "@/lib/link";
import { limparJpeg } from "@/lib/foto.mjs";
import { validar, type Modalidade } from "@/lib/prefichas.mjs";
import { CERTIDAO_MAX, conferirCasal, tipoCertidao, vincularPorCpf } from "@/lib/casais.mjs";

export type Estado = { vez: number; ok?: boolean; link?: string; aviso?: string; erros?: Record<string, string>; valores?: Record<string, string> };

export async function enviar(slug: string, anterior: Estado, dados: FormData): Promise<Estado> {
  const entrada = Object.fromEntries([...dados].filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v)]));
  const arquivo = dados.get("certidao");
  const volta = (x: Partial<Estado>): Estado => ({ vez: anterior.vez + 1, valores: entrada, ...x });
  if (entrada.website) return { vez: anterior.vez + 1, ok: true }; // campo isca
  const [camp] = await db()`select * from app.publico(${slug})`;
  if (!camp) return volta({ aviso: "Acampamento não encontrado." });

  const conta = await eu(slug);
  const estado = await noContexto("", camp.id, async (tx): Promise<Estado> => {
    const modalidades = await tx<Modalidade[]>`select * from app.modalidade where ativa order by ordem`;
    const [{ termos }] = await tx`select termos from app.acampamento`;
    const { valores, erros } = validar(entrada, modalidades, termos.length);
    if (Object.keys(erros).length) return volta({ erros, aviso: "Confira os campos marcados." });

    const [{ conta_obrigatoria }] = await tx`select conta_obrigatoria from app.acampamento`;
    if (conta_obrigatoria && !conta) return volta({ aviso: "Entre na sua conta para fazer a pré-ficha." });
    if (conta) {
      if (valores.cpf.replace(/\D/g, "") !== conta.cpf) return volta({ erros: { cpf: "Use o CPF da sua conta." }, aviso: "Cada conta é de uma pessoa. Para inscrever outra, saia da conta." });
      const fez = await tx`select app.part_fez(${slug}, ${conta.sessao}) as m`;
      if (fez.some((x) => x.m === valores.modalidade)) return volta({ erros: { modalidade: "Você já fez esta modalidade." }, aviso: "Confira os campos marcados." });
    }

    const h = await headers(); // atrás do cloudflared, o IP real vem neste cabeçalho
    const ip = h.get("cf-connecting-ip") ?? "local";
    const [{ pode }] = await tx`select app.permitir_envio(${camp.id + ":" + ip}, 20) as pode`;
    if (!pode) return volta({ aviso: "Muitos envios. Tente novamente mais tarde." });

    // trava por pessoa: dois envios simultâneos não duplicam
    await tx`select pg_advisory_xact_lock(hashtext(${camp.id + valores.nome_completo.toLowerCase() + valores.data_nascimento}))`;
    const [ja] = await tx`select 1 from app.pre_ficha where lower(nome_completo) = lower(${valores.nome_completo})
      and data_nascimento = ${valores.data_nascimento} and status in ('aguardando','em_contato')`;
    if (ja) return volta({ aviso: "Já existe uma pré-ficha na fila com este nome e data de nascimento. Fale com a coordenação." });

    let certidao: { tipo: string; conteudo: Buffer } | null = null;
    const casal = modalidades.find((m) => m.valor === valores.modalidade)?.regra === "casais";
    if (casal) {
      const [{ exige }] = await tx`select casais_exige_certidao as exige from app.acampamento`;
      if (arquivo instanceof File && arquivo.size) {
        const conteudo = arquivo.size <= CERTIDAO_MAX ? Buffer.from(await arquivo.arrayBuffer()) : null;
        const tipo = conteudo && tipoCertidao(conteudo);
        if (!tipo) return volta({ erros: { certidao: "Envie PDF, JPG ou PNG de até 4 MB." }, aviso: "Confira os campos marcados." });
        certidao = { tipo, conteudo: conteudo! };
      } else if (exige) return volta({ erros: { certidao: "Anexe a certidão de casamento religioso." }, aviso: "Confira os campos marcados." });
      const [{ tentar }] = await tx`select app.permitir_envio(${"casal:" + camp.id + ":" + ip}, 8) as tentar`;
      if (!tentar) return volta({ aviso: "Muitas tentativas. Fale com a coordenação." });
      const c = await conferirCasal(tx, { cpf: valores.cpf, conjugeCpf: valores.conjuge_cpf });
      if (Object.keys(c.erros).length) return volta({ erros: c.erros, aviso: "Confira os campos marcados." });
    }

    const envio = dados.get("foto");
    let foto: Buffer | null = null;
    if (envio instanceof File && envio.size) {
      foto = envio.size <= 300 * 1024 ? limparJpeg(Buffer.from(await envio.arrayBuffer())) : null;
      if (!foto) return volta({ erros: { foto: "Não consegui usar essa foto. Escolha outra ou envie sem foto." }, aviso: "Confira os campos marcados." });
    }

    const { nome_completo, data_nascimento, telefone, email, cidade, uf, modalidade, ...resto } = valores;
    const { codigo, hash } = novoCodigo();
    const [nova] = await tx`insert into app.pre_ficha
      (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos, acesso_hash)
      values (${camp.id}, ${modalidade}, ${nome_completo}, ${data_nascimento}, ${telefone}, ${email}, ${cidade}, ${uf},
              ${tx.json(resto)}, ${tx.json(termos)}, ${hash}) returning id`;
    if (foto) await tx`insert into app.foto_pre_ficha (acampamento_id, pre_ficha_id, dados) values (${camp.id}, ${nova.id}, ${foto})`;
    if (casal) {
      if (certidao) await tx`insert into app.certidao (acampamento_id, pre_ficha_id, tipo, conteudo) values (${camp.id}, ${nova.id}, ${certidao.tipo}, ${certidao.conteudo})`;
      await vincularPorCpf(tx, nova.id, valores.conjuge_cpf);
    }
    if (conta) await tx`select app.part_vincular(${slug}, ${conta.sessao}, ${hash})`;
    return { vez: anterior.vez + 1, ok: true, link: `/${slug}/acompanhar/${codigo}` };
  });
  // só depois de gravada; a resposta ao visitante não espera a Orkesio
  const { link } = estado;
  if (link) after(() => avisarPreFicha({ id: camp.id, nome: camp.nome }, entrada.telefone, link));
  return estado;
}
