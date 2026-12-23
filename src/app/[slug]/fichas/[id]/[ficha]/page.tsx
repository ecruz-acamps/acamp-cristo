import { Aviso, Titulo } from "../../../../ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao, salvar } from "../../acoes";
import { Formulario } from "../../formulario";

export default async function Ficha({ params, searchParams }: {
  params: Promise<{ slug: string; id: string; ficha: string }>; searchParams: Promise<{ anexo?: string }>;
}) {
  const { slug, id, ficha } = await params;
  const { anexo } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^\d{1,18}$/.test(ficha)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [f] = await tx`select e.encerrada_em, f.nome_completo, f.data_nascimento::text, f.telefone, f.cidade, f.uf, f.dados,
        p.pre_ficha_id as na_edicao, p.numero, p.nucleo_id, p.altura, p.peso, p.camiseta, p.pagamento_forma, p.pago, p.observacao
      from app.pre_ficha f join app.edicao e on e.id = ${id} and e.modalidade = f.modalidade
      left join app.participacao p on p.edicao_id = e.id and p.pre_ficha_id = f.id where f.id = ${ficha}`;
    return f ? { f, nucleos: await tx`select id, nome from app.nucleo order by nome`,
      whatsapp: await tx`select c.id::text from app.comprovante c join app.ficha_online o on o.id = c.ficha_id
        where o.edicao_id = ${id} and o.pre_ficha_id = ${ficha} order by c.recebido_em`,
      anexos: await tx`select id, nome, especie, to_char(em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') as quando from app.ficha_anexo where edicao_id = ${id} and pre_ficha_id = ${ficha} order by em` } : null;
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
      {f.na_edicao && pode(permissoes, "prefichas.editar") && (
        <div className="card p-4 mb-4 space-y-3 text-sm">
          <h2 className="font-semibold text-[var(--ink)]">Ficha preenchida e comprovante (foto ou PDF)</h2>
          <p className="text-xs text-[var(--ink-soft)]/70">Pagamento por PIX só fica marcado como pago com o comprovante anexado. Envie o comprovante e depois marque o pago.</p>
          {anexo && <Aviso erro={anexo !== "ok"}>{anexo === "ok" ? "Salvo." : anexo === "grande" ? "Arquivo acima de 8 MB." : anexo === "tipo" ? "Envie um PDF, JPG ou PNG." : "Não foi possível salvar."}</Aviso>}
          {d.whatsapp.map((c, i) => <p key={c.id}><a className="btn-link" href={`/${slug}/comprovantes/${c.id}`} target="_blank" rel="noopener">Comprovante {i + 1} recebido pelo WhatsApp</a></p>)}
          <ul className="space-y-1">{d.anexos.map((a) => (<li key={a.id} className="flex flex-wrap items-center gap-3">
            <a href={`/${slug}/fichas/${id}/${ficha}/anexo?a=${a.id}`} className="btn-link">{a.nome}</a>{a.especie === "comprovante" && <span className="text-xs font-semibold">comprovante do PIX</span>}<span className="text-xs text-[var(--ink-soft)]/60">{a.quando}</span>
            {editar && <form method="post" encType="multipart/form-data" action={`/${slug}/fichas/${id}/${ficha}/anexo`}><input type="hidden" name="remover" value={a.id} /><button className="btn-danger-link text-xs">Remover</button></form>}</li>))}</ul>
          {editar && (<form method="post" encType="multipart/form-data" action={`/${slug}/fichas/${id}/${ficha}/anexo`} className="flex flex-wrap items-center gap-2">
            <select name="especie" aria-label="O que é o arquivo" className="input text-sm !w-auto"><option value="ficha">Ficha preenchida</option><option value="comprovante">Comprovante do PIX</option></select>
            <input type="file" name="arquivo" required accept="application/pdf,image/jpeg,image/png" className="text-sm" /><button className="qd-btn qd-btn-ghost text-sm">Enviar</button></form>)}
        </div>)}
      {editar && f.na_edicao && (
        <details className="card p-4 mb-4 text-sm"><summary className="cursor-pointer font-semibold text-[var(--ink)]">Retirar da missão</summary>
          <p className="my-2 text-xs text-[var(--ink-soft)]/70">A pessoa volta para a fila, na posição que tinha. O número, o pagamento e os arquivos desta ficha são apagados, e o cartão da ficha online fica livre.</p>
          <form action={acao.bind(null, slug, id)}><input type="hidden" name="acao" value="retirar" /><input type="hidden" name="ficha" value={ficha} /><button className="btn-danger-link">Confirmar retirada</button></form></details>)}
      {editar && f.na_edicao && (
        <form className="card p-4 space-y-3" action={acao.bind(null, slug, id)}><h2 className="font-semibold text-[var(--ink)]">Desistiu</h2>
          <input type="hidden" name="acao" value="desistir" /><input type="hidden" name="ficha" value={ficha} />
          <label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Motivo<input name="motivo" required maxLength={500} className="input text-sm w-full" /></label><button className="btn-danger-link">Registrar desistência</button></form>)}
    </div>
  );
}
