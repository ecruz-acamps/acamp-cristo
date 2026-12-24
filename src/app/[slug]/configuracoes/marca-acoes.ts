"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { conferirCores, png } from "@/lib/marca.mjs";
import { CARTAO_PADRAO, conferirModeloCartao } from "@/lib/cartao.mjs";

export async function acaoMarca(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  const volta = (q: string): never => {
    revalidatePath(`/${slug}`, "layout"); // o menu e as cores vêm do layout
    return redirect(`/${slug}/configuracoes?aba=marca&${q}`);
  };
  const t = (k: string) => String(dados.get(k) ?? "");
  const acao = t("acao");
  let principal: string | null = null, destaque: string | null = null, logo: Buffer | null = null;
  if (acao === "cores") {
    principal = t("principal").toLowerCase(); destaque = t("destaque").toLowerCase();
    const erro = conferirCores(principal, destaque);
    if (erro) volta(`falha=${encodeURIComponent(erro)}`);
  }
  if (acao === "logo" || acao === "logoimpressao") {
    const arquivo = dados.get("logo");
    logo = arquivo instanceof File ? Buffer.from(await arquivo.arrayBuffer()) : null;
    if (!logo || !png(logo)) volta(`falha=${encodeURIComponent("Escolha uma imagem de até 300 KB.")}`);
  }
  await noContexto(contaId, acampamento.id, async (tx) => {
    if (acao === "cores" || acao === "padrao") await tx`update app.acampamento set cor_principal = ${principal}, cor_destaque = ${destaque}`;
    else if (acao === "logo" || acao === "semlogo") await tx`update app.acampamento set logo = ${logo}`;
    else if (acao === "logoimpressao" || acao === "semlogoimpressao") await tx`update app.acampamento set logo_impressao = ${logo}`;
    else return;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${acampamento.id}, ${contaId}, ${"config.marca_" + acao}, '{}')`;
  });
  volta("ok=1");
}

export async function acaoCartao(slug: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  const volta = (q: string): never => redirect(`/${slug}/configuracoes?aba=pix&${q}`);
  const texto = String(dados.get("mensagem") ?? "").replace(/\r\n?/g, "\n").trim();
  const igual = !texto || texto === CARTAO_PADRAO;
  if (!igual && !conferirModeloCartao(texto)) volta(`falha=${encodeURIComponent("O cartão precisa ter {numero}, {contra_senha} e {link}.")}`);
  await noContexto(contaId, acampamento.id, async (tx) => {
    await tx`update app.acampamento set mensagem_cartao = ${igual ? null : texto}`;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe) values (${acampamento.id}, ${contaId}, 'config.cartao', '{}')`;
  });
  volta(`aviso=${encodeURIComponent("Mensagem do cartão salva.")}`);
}
