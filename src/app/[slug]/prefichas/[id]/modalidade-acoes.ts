"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { revisarModalidade } from "@/lib/modalidade.mjs";
import { CERTIDAO_MAX, tipoCertidao } from "@/lib/casais.mjs";

async function acesso(slug: string, id: string) {
  const x = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!podeAgirNaFila(x.permissoes) || !/^\d{1,18}$/.test(id)) redirect(`/${slug}/prefichas`);
  return x;
}

export async function trocarModalidade(slug: string, id: string, volta: "ficha" | "revisar", dados: FormData) {
  const { contaId, acampamento } = await acesso(slug, id);
  const nova = String(dados.get("manter") ?? dados.get("modalidade") ?? "");
  const erro = await noContexto(contaId, acampamento.id, (tx) => revisarModalidade(tx, acampamento.id, id, nova));
  const base = volta === "revisar" ? `/${slug}/prefichas/revisar` : `/${slug}/prefichas/${id}`;
  redirect(erro ? `${base}?aviso=${encodeURIComponent(erro)}` : base);
}

export async function certidao(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento } = await acesso(slug, id);
  const remover = dados.get("acao") === "remover";
  const arquivo = dados.get("certidao");
  const conteudo = !remover && arquivo instanceof File && arquivo.size && arquivo.size <= CERTIDAO_MAX ? Buffer.from(await arquivo.arrayBuffer()) : null;
  const tipo = conteudo && tipoCertidao(conteudo);
  if (!remover && !tipo) redirect(`/${slug}/prefichas/${id}?aviso=${encodeURIComponent("Envie PDF, JPG ou PNG de até 4 MB.")}`);
  await noContexto(contaId, acampamento.id, async (tx) => {
    const [f] = await tx`select 1 from app.pre_ficha where id = ${id} for no key update`;
    if (!f) return;
    const apagadas = (await tx`delete from app.certidao where pre_ficha_id = ${id}`).count;
    if (tipo) await tx`insert into app.certidao (acampamento_id, pre_ficha_id, tipo, conteudo) values (${acampamento.id}, ${id}, ${tipo}, ${conteudo})`;
    else if (!apagadas) return;
    await tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto) values (${acampamento.id}, ${id}, 'observacao',
      ${tipo ? "Certidão de casamento religioso anexada pela equipe." : "Certidão de casamento religioso removida."})`;
  });
  redirect(`/${slug}/prefichas/${id}`);
}
