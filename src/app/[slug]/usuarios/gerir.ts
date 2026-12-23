"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { PERMISSOES, podeConceder } from "@/lib/permissoes.mjs";
import { gerarHash } from "@/lib/senha.mjs";

export async function gerir(slug: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "usuarios.gerenciar");
  const t = (k: string) => String(dados.get(k) ?? "").trim();
  const a = acampamento.id, tipo = t("acao"), pessoa = t("pessoa");
  const hash = tipo === "senha" && String(dados.get("senha")).length >= 10 ? await gerarHash(String(dados.get("senha"))) : "";
  let ok = false;
  try {
    ok = await noContexto(contaId, a, async (tx) => {
      // ninguém mexe em quem tem permissões que ele não tem, nem no próprio acesso
      const alvo = async () => {
        const [p] = await tx`select conta_id from app.pessoa where id = ${pessoa}`;
        const linhas = await tx`select unnest(f.permissoes) as x from app.pessoa_perfil pp join app.perfil f on f.id = pp.perfil_id where pp.pessoa_id = ${pessoa}`;
        return !!p && p.conta_id !== contaId && podeConceder(permissoes, linhas.map((l) => l.x as string));
      };
      let n = 0;
      if (tipo === "senha") {
        if (hash) n = (await tx`select app.senha_redefinir(${pessoa}, ${hash}) as ok`)[0].ok ? 1 : 0;
      } else if (tipo === "tirarperfil") {
        if (await alvo()) n = (await tx`delete from app.pessoa_perfil where pessoa_id = ${pessoa} and perfil_id = ${t("perfil")}`).count;
      } else if (tipo === "missoes") {
        // só o administrador geral diz quais missões cada um vê
        const marcadas = dados.getAll("m").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x));
        if (permissoes.includes("*") && await alvo()) {
          await tx`delete from app.pessoa_edicao where pessoa_id = ${pessoa}`;
          if (marcadas.length) await tx`insert into app.pessoa_edicao (acampamento_id, pessoa_id, edicao_id)
            select ${a}, ${pessoa}, id from app.edicao where id in ${tx(marcadas)}`;
          n = 1;
        }
      } else if (tipo === "remover") {
        if (await alvo()) {
          await tx`delete from app.pessoa_perfil where pessoa_id = ${pessoa}`;
          await tx`delete from app.pessoa_edicao where pessoa_id = ${pessoa}`;
          n = (await tx`update app.pessoa set conta_id = null where id = ${pessoa}`).count;
        }
      } else if (tipo === "perfil" || tipo === "novoperfil" || tipo === "apagarperfil") {
        const marcadas = PERMISSOES.map(([c]) => c).filter((c) => dados.getAll("p").includes(c));
        const id = t("perfil");
        const [atual] = id ? await tx`select nome, permissoes from app.perfil where id = ${id}` : [];
        if (tipo !== "novoperfil" && (!atual || atual.nome === "Administrador" || !podeConceder(permissoes, atual.permissoes))) return false;
        if (!podeConceder(permissoes, marcadas)) return false;
        const nome = t("nome").slice(0, 60);
        if (tipo === "novoperfil" && nome) n = (await tx`insert into app.perfil (acampamento_id, nome, permissoes) values (${a}, ${nome}, ${marcadas})`).count;
        if (tipo === "perfil") n = (await tx`update app.perfil set permissoes = ${marcadas} where id = ${id}`).count;
        if (tipo === "apagarperfil") n = (await tx`delete from app.perfil f where id = ${id}
          and not exists (select 1 from app.pessoa_perfil pp where pp.perfil_id = f.id)`).count;
      }
      if (n) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${a}, ${contaId}, ${"usuarios." + tipo}, ${tx.json({ pessoa: pessoa || null, perfil: t("perfil") || t("nome") || null })})`;
      return n > 0;
    });
  } catch { ok = false; }
  redirect(`/${slug}/usuarios?${ok ? "ok=1" : "erro=gerir"}`);
}
