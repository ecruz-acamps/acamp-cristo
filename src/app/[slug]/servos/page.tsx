import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

export default async function Servos({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar", "quadrante.setor"]);
  const edicoes = await noContexto(contaId, acampamento.id, (tx) => tx`select e.id from app.edicao e join app.modalidade m on m.valor = e.modalidade
    order by (e.encerrada_em is not null), e.ordem nulls first, m.ordem, e.numero desc`);
  const escolhida = (await cookies()).get("edicao")?.value;
  const alvo = edicoes.find((e) => e.id === escolhida) ?? edicoes[0];
  if (alvo) redirect(`/${slug}/servos/${alvo.id}`);
  return <><h1>Quadrante de Servos</h1><p>Crie a primeira missão em Edições.</p></>;
}
