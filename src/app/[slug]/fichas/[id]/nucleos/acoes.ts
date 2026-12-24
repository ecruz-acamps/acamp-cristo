"use server";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export async function salvarRecebidas(slug: string, edicaoId: string, dados: FormData) {
  const { contaId, acampamento } = await exigirAcesso(slug, "prefichas.editar");
  const nucleo = String(dados.get("nucleo")), n = Math.trunc(Number(dados.get("recebidas")));
  await noContexto(contaId, acampamento.id, (tx) => n >= 1 && n <= 9999
    ? tx`insert into app.nucleo_recebidas values (${acampamento.id}, ${edicaoId}, ${nucleo}, ${n})
        on conflict (edicao_id, nucleo_id) do update set recebidas = excluded.recebidas`
    : tx`delete from app.nucleo_recebidas where edicao_id = ${edicaoId} and nucleo_id = ${nucleo}`);
  redirect(`/${slug}/fichas/${edicaoId}/nucleos`);
}
