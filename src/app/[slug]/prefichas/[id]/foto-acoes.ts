"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { limparJpeg } from "@/lib/foto.mjs";

export async function acaoFoto(slug: string, id: string, dados: FormData) {
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!podeAgirNaFila(permissoes) || !/^\d{1,18}$/.test(id)) redirect(`/${slug}/prefichas`);
  const remover = dados.get("acao") === "remover", arquivo = dados.get("foto");
  const jpeg = !remover && arquivo instanceof File && arquivo.size ? limparJpeg(Buffer.from(await arquivo.arrayBuffer())) : null;
  const ok = (remover || jpeg) && await noContexto(contaId, acampamento.id, async (tx) => {
    const [f] = await tx`select 1 from app.pre_ficha where id = ${id}`; // só ficha que a pessoa enxerga
    if (!f) return false;
    if (remover) await tx`delete from app.foto_pre_ficha where pre_ficha_id = ${id}`;
    else await tx`insert into app.foto_pre_ficha (acampamento_id, pre_ficha_id, dados) values (${acampamento.id}, ${id}, ${jpeg!})
      on conflict (pre_ficha_id) do update set dados = excluded.dados, atualizada_em = now()`;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, ${remover ? "preficha.foto_removida" : "preficha.foto"}, ${tx.json({ ficha: id })})`;
    return true;
  });
  redirect(`/${slug}/prefichas/${id}${ok ? "" : "?erro=foto"}`);
}
