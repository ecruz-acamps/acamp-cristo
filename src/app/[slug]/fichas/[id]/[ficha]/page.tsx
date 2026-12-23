import { Aviso, Titulo } from "../../../../ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao, salvar } from "../../acoes";
import { Formulario } from "../../formulario";

export default async function Ficha({ params }: { params: Promise<{ slug: string; id: string; ficha: string }> }) {
  const { slug, id, ficha } = await params;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^\d{1,18}$/.test(ficha)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [f] = await tx`select e.encerrada_em, f.nome_completo, f.data_nascimento::text, f.telefone, f.cidade, f.uf, f.dados,
        p.pre_ficha_id as na_edicao, p.numero, p.nucleo_id, p.altura, p.peso, p.camiseta, p.pagamento_forma, p.pago, p.observacao
      from app.pre_ficha f join app.edicao e on e.id = ${id} and e.modalidade = f.modalidade
      left join app.participacao p on p.edicao_id = e.id and p.pre_ficha_id = f.id where f.id = ${ficha}`;
    return f ? { f, nucleos: await tx`select id, nome from app.nucleo order by nome` } : null;
  });
  if (!d) notFound();
  const { f } = d;
  const editar = pode(permissoes, "prefichas.editar") && !f.encerrada_em;
  const s = (v: unknown) => (v == null ? "" : String(v));
  const valores = {
    numero: s(f.numero), nucleo: s(f.nucleo_id), nome: f.nome_completo, nascimento: f.data_nascimento, sexo: s(f.dados.sexo),
    telefone: f.telefone, cpf: s(f.dados.cpf), endereco: s(f.dados.logradouro), bairro: s(f.dados.bairro), cidade: f.cidade, uf: f.uf,
    altura: s(f.altura), peso: s(f.peso), camiseta: s(f.camiseta), forma: s(f.pagamento_forma), pago: f.pago ? "1" : "", observacao: s(f.observacao),
  };
  return (
    <div data-tela className="max-w-2xl">
      <Link href={`/${slug}/fichas/${id}`} className="btn-link text-sm">← Fichas</Link>
      <Titulo texto={f.nome_completo} />
      {!f.na_edicao && <Aviso>Está na fila e ainda não nesta edição. Ao salvar, a pessoa é incluída.</Aviso>}
      <div className="card p-4 mb-4"><Formulario salvar={salvar.bind(null, slug, id, ficha)} valores={valores} nucleos={d.nucleos as never} base={`/${slug}/fichas/${id}`} desabilitado={!editar} /></div>
      {editar && f.na_edicao && (
        <form className="card p-4 space-y-3" action={acao.bind(null, slug, id)}><h2 className="font-semibold text-[var(--ink)]">Desistiu</h2>
          <input type="hidden" name="acao" value="desistir" /><input type="hidden" name="ficha" value={ficha} />
          <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Motivo<input name="motivo" required maxLength={500} className="input text-sm w-full" /></label><button className="btn-danger-link">Registrar desistência</button></form>)}
    </div>
  );
}
