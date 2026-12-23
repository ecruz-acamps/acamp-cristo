import { exigirAcesso } from "@/lib/auth";
import { db, noContexto } from "@/lib/db";
import { gerarPdfFicha } from "@/lib/pdf-ficha.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; edicao: string; id: string }> }) {
  const { slug, edicao, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (![edicao, id].every((x) => /^[0-9a-f-]{36}$/.test(x))) return new Response(null, { status: 404 });
  // o RLS limita o responsável às fichas do próprio núcleo
  const f = await noContexto(contaId, acampamento.id, async (tx) => {
    const [r] = await tx`select f.numero, f.dados, f.termos_aceitos, f.enviada_em, f.aprovada_em, n.nome as nucleo, e.numero as edicao_numero, m.rotulo,
        (select p.nome from app.pessoa p where p.conta_id = f.aprovada_por limit 1) as aprovador,
        (select s.dados from app.ficha_selfie s where s.ficha_id = f.id) as selfie
      from app.ficha_online f join app.nucleo n on n.id = f.nucleo_id join app.edicao e on e.id = f.edicao_id
      join app.modalidade m on m.valor = e.modalidade where f.id = ${id} and f.edicao_id = ${edicao} and f.dados is not null`;
    // o PDF tem dados de saúde: baixar fica registrado
    if (r) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'ficha_online.pdf', ${tx.json({ ficha: id })})`;
    return r;
  });
  if (!f) return new Response("Ficha não encontrada ou ainda não preenchida.", { status: 404 });
  const [logo] = await db()`select app.marca_logo(${slug}) as logo`;
  const pdf = await gerarPdfFicha({ acampamento: acampamento.nome, edicao: `${f.edicao_numero}º ${f.rotulo}`, numero: f.numero, nucleo: f.nucleo,
    dados: f.dados, termos: f.termos_aceitos, selfie: f.selfie, logo: logo?.logo ?? null, enviadaEm: f.enviada_em, aprovadaEm: f.aprovada_em, aprovadaPor: f.aprovador });
  const nome = `${String(f.numero).padStart(3, "0")} - ${f.dados.nome}.pdf`;
  return new Response(new Uint8Array(pdf), { headers: {
    "content-type": "application/pdf", "cache-control": "private, no-store", "x-content-type-options": "nosniff",
    "content-disposition": `inline; filename="${nome.normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "")}"; filename*=UTF-8''${encodeURIComponent(nome)}`,
  } });
}
