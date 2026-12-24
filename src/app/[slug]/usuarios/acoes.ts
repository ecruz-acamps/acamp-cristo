"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeConceder } from "@/lib/permissoes.mjs";
import { gerarHash } from "@/lib/senha.mjs";

export async function adicionar(slug: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "usuarios.gerenciar");
  const nome = String(dados.get("nome")).trim();
  const email = String(dados.get("email")).trim().toLowerCase();
  const senha = String(dados.get("senha"));
  const perfilId = String(dados.get("perfil"));
  const pessoaId = String(dados.get("pessoa") ?? "");
  if (!nome || !email.includes("@") || senha.length < 10) redirect(`/${slug}/usuarios?erro=dados`);

  const hash = await gerarHash(senha);
  const ok = await noContexto(contaId, acampamento.id, async (tx) => {
    const [perfil] = await tx`select id, nome, permissoes from app.perfil where id = ${perfilId}`;
    if (!perfil || !podeConceder(permissoes, perfil.permissoes)) return false;
    const [{ id }] = await tx`select app.conta_obter_ou_criar(${email}, ${hash}) as id`;
    const [pessoa] = pessoaId
      ? await tx`update app.pessoa set conta_id = ${id} where id = ${pessoaId} and conta_id is null returning id`
      : await tx`insert into app.pessoa (acampamento_id, conta_id, nome) values (${acampamento.id}, ${id}, ${nome})
          on conflict (acampamento_id, conta_id) do update set nome = excluded.nome returning id`;
    if (!pessoa) return false;
    await tx`insert into app.pessoa_perfil values (${acampamento.id}, ${pessoa.id}, ${perfil.id}) on conflict do nothing`;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'perfil.concedido', ${tx.json({ email, perfil: perfil.nome })})`;
    return true;
  }).catch(() => false); // ex.: este e-mail já está ligado a outra pessoa
  redirect(`/${slug}/usuarios${ok ? "" : "?erro=perfil"}`);
}

/** Libera (com um perfil) ou recusa quem se cadastrou e confirmou o e-mail. */
export async function pedido(slug: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "usuarios.gerenciar");
  const id = String(dados.get("pedido")), perfilId = String(dados.get("perfil") ?? ""), liberar = dados.get("acao") === "liberar";
  const ok = await noContexto(contaId, acampamento.id, async (tx) => {
    const [p] = await tx`select id, nome, email from app.pedido_acesso where id = ${id}`;
    if (!p) return false;
    if (liberar) {
      const [perfil] = await tx`select id, nome, permissoes from app.perfil where id = ${perfilId}`;
      if (!perfil || !podeConceder(permissoes, perfil.permissoes)) return false;
      const [{ conta }] = await tx`select app.pedido_conta(${id}) as conta`;
      if (!conta) return false;
      const [pessoa] = await tx`insert into app.pessoa (acampamento_id, conta_id, nome) values (${acampamento.id}, ${conta}, ${p.nome})
        on conflict (acampamento_id, conta_id) do update set nome = app.pessoa.nome returning id`;
      await tx`insert into app.pessoa_perfil values (${acampamento.id}, ${pessoa.id}, ${perfil.id}) on conflict do nothing`;
    }
    await tx`delete from app.pedido_acesso where id = ${id}`;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, ${liberar ? "perfil.concedido" : "pedido.recusado"}, ${tx.json({ email: p.email })})`;
    return true;
  }).catch(() => false);
  redirect(`/${slug}/usuarios?${ok ? "ok=1" : "erro=perfil"}`);
}
