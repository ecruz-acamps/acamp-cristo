import { pode } from "@/lib/permissoes.mjs";
import { Aviso, Tabela, TD, Titulo } from "../../../../ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { ROTULOS, formatarSenha, remediosPorHorario } from "@/lib/ficha-online.mjs";
import { acao } from "../../acoes";
import { acaoComprovante } from "../../../comprovantes/acoes";
import { numeroWhatsapp } from "@/lib/whatsapp-regras.mjs";
import { Imprimir } from "../../imprimir";

const data = (s: string) => s.split("-").reverse().join("/");

export default async function Ficha({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string; id: string }>; searchParams: Promise<{ ok?: string; aviso?: string }>;
}) {
  const { slug, edicao, id } = await params;
  const { ok, aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (![edicao, id].every((x) => /^[0-9a-f-]{36}$/.test(x))) notFound();
  const [f] = await noContexto(contaId, acampamento.id, async (tx) => {
    const r = await tx`select f.numero, f.contra_senha, f.status, f.dados, f.termos_aceitos, f.enviada_em, f.aprovada_em, f.motivo_devolucao,
        n.nome as nucleo, e.numero as edicao_numero, e.encerrada_em, m.rotulo,
        exists (select 1 from app.ficha_selfie s where s.ficha_id = f.id) as selfie,
        (select x.nome_completo from app.pre_ficha x where x.modalidade = e.modalidade and x.status in ('aguardando','em_contato','confirmado')
          and regexp_replace(coalesce(x.dados->>'cpf',''), '[^0-9]', '', 'g') = f.dados->>'cpf' limit 1) as na_fila,
        f.pago_conferido_em is not null as conferido,
        array(select c.id::text from app.comprovante c where c.ficha_id = f.id order by c.recebido_em) as comprovantes,
        exists (select 1 from app.participacao p where p.edicao_id = f.edicao_id and p.pre_ficha_id = f.pre_ficha_id) as na_edicao
      from app.ficha_online f join app.nucleo n on n.id = f.nucleo_id join app.edicao e on e.id = f.edicao_id
      join app.modalidade m on m.valor = e.modalidade where f.id = ${id} and f.edicao_id = ${edicao}`;
    // ver dados de saúde fica registrado
    if (r[0]?.dados) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'ficha_online.ver', ${tx.json({ ficha: id })})`;
    return r;
  });
  if (!f) notFound();
  const d = f.dados as Record<string, any> | null;
  const base = `/${slug}/fichas-online/${edicao}`;
  const botao = acao.bind(null, slug, edicao);
  const oculto = (tipo: string) => (<><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="ficha" value={id} /></>);
  const sim = (v: unknown) => (v ? "Sim" : "Não");
  const linhas: [string, unknown][] = d ? [
    ["Nascimento", data(d.nascimento)], ["Sexo", d.sexo], ["CPF", d.cpf], ["RG", d.rg], ["Celular", d.celular], ["Telefone fixo", d.telefoneFixo],
    ["E-mail", d.email], ["Endereço", `${d.endereco}, ${d.numero_endereco} · ${d.bairro} · ${d.cidade}/${d.uf}${d.cep ? ` · CEP ${d.cep}` : ""}`],
    ["Altura / peso", `${d.altura ?? "—"} m / ${d.peso ?? "—"} kg`], ["Camiseta", d.camiseta], ["Rede social", d.redeSocial],
    ["Batizado / 1ª comunhão / crismado", `${sim(d.batizado)} / ${sim(d.comunhao)} / ${sim(d.crismado)}`],
    ["Casou na Igreja / segunda união", `${sim(d.casouIgreja)} / ${sim(d.segundaUniao)}`], ["Movimento ou pastoral", d.pastoral],
    ...(d.remedio === "sim" ? remediosPorHorario(d).map(([h, t]): [string, unknown] => [`Remédio · ${h}`, t]) : [["Remédios", "Não toma"] as [string, unknown]]),
    ["Alergia a medicamento", d.alergiaMedicacao ?? ("alergiaMedicacao" in d ? "Não" : "—")], ["Outras alergias", d.alergia], ["Restrição médica", d.restricao], ["Vício", d.vicio],
    ["Parente ou amigo", d.parente], ["Quem convidou", d.quemConvidou], ["Motivo", d.motivo],
    ...d.responsaveis.map((r: Record<string, string>, i: number): [string, string] => [`Responsável ${i + 1}`, `${r.nome} (${r.parentesco}) · ${r.telefone}`]),
    ["Assinatura digital", d.assinatura],
  ] : [];
  return (
    <div data-tela className="max-w-3xl">
      <Link href={base} className="naoimprime btn-link text-sm">← Lista</Link>
      <Titulo texto={`Ficha nº ${f.numero}${d ? ` · ${d.nome}` : ""}`} sub={`${acampamento.nome} · ${f.edicao_numero}º ${f.rotulo} · núcleo ${f.nucleo} · ${ROTULOS[f.status]}`} />
      <div className="naoimprime"><Aviso erro={!!aviso}>{aviso ?? (ok ? "Salvo." : null)}</Aviso></div>
      {f.motivo_devolucao && <Aviso erro>Correção pedida: {f.motivo_devolucao}</Aviso>}
      {f.selfie && <img className="w-36 h-36 object-cover rounded-lg mb-4" src={`${base}/${id}/selfie`} alt={`Selfie da ficha ${f.numero}`} />}
      {f.status === "ENVIADA" && pode(permissoes, "prefichas.editar") && <p className="text-sm mb-3">{f.na_fila ? `Pré-ficha encontrada pelo CPF: ${f.na_fila}.` : "Nenhuma pré-ficha na fila com este CPF."}</p>}
      {d && (<>
        <Tabela>{linhas.map(([k, v]) => <tr key={k}><th className={`${TD} text-left text-xs font-medium text-[var(--ink-soft)]/70 w-56`}>{k}</th><td className={TD}>{String(v ?? "—")}</td></tr>)}</Tabela>
        <h2 className="font-semibold text-[var(--ink)] mb-2">Termos aceitos</h2>
        {(f.termos_aceitos as string[]).map((t, i) => <p key={i} className="text-xs text-[var(--ink-soft)] mb-2">{t}</p>)}
        <p className="text-xs text-[var(--ink-soft)]/60 mb-4">Enviada em {new Date(f.enviada_em).toLocaleString("pt-BR")}{f.aprovada_em ? ` · aprovada em ${new Date(f.aprovada_em).toLocaleString("pt-BR")}` : ""}</p></>)}
      <div className="naoimprime space-y-4">
        {d && (<div className="card p-4 flex flex-wrap items-center gap-3 text-sm">
          <span>Pagamento: <strong>{f.conferido ? "conferido" : "não conferido"}</strong></span>
          <form action={acaoComprovante.bind(null, slug, `${base}/${id}`)}><input type="hidden" name="acao" value={f.conferido ? "desfazer" : "conferir"} /><input type="hidden" name="ficha" value={id} />
            <button className="qd-btn-ghost text-sm">{f.conferido ? "Desfazer" : "Marcar conferido"}</button></form>
          {(f.comprovantes as string[]).map((c, i) => <a key={c} className="btn-link" href={`/${slug}/comprovantes/${c}`} target="_blank" rel="noopener">Comprovante {i + 1}</a>)}
          {numeroWhatsapp(d.celular) && <a className="btn-link" href={`https://wa.me/${numeroWhatsapp(d.celular)}`} target="_blank" rel="noopener">Abrir conversa no WhatsApp</a>}
        </div>)}
        {d && <p className="flex flex-wrap gap-3"><a className="qd-btn-ghost text-sm" href={`${base}/${id}/pdf`} target="_blank" rel="noopener">PDF da ficha</a>
          <Imprimir texto="Imprimir esta tela" classe="qd-btn-ghost text-sm" /></p>}
        {!f.encerrada_em && (<>
          {f.status === "ENVIADA" && (<div className="card p-4 space-y-3">
            <form action={botao}>{oculto("aprovar")}<button className="btn-primary px-4 py-2 text-sm">Aprovar e incluir na edição</button></form>
            <form className="space-y-2" action={botao}>{oculto("devolver")}<label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">O que precisa corrigir<input name="motivo" required maxLength={500} className="input text-sm w-full" /></label><button className="qd-btn-ghost text-sm">Devolver</button></form></div>)}
          {f.status !== "APROVADA" && (<div className="card p-4 flex flex-wrap items-center gap-3 text-sm"><span>Contra-senha: <code className="font-mono font-bold">{formatarSenha(f.contra_senha)}</code></span>
            <form action={botao}>{oculto("senha")}<button className="qd-btn-ghost text-sm">Trocar contra-senha (cartão perdido)</button></form></div>)}
          {(f.status === "ENVIADA" || f.status === "DEVOLVIDA") && !f.na_edicao && (
            <details className="card p-4 text-sm"><summary className="cursor-pointer text-[var(--signal)]">Apagar o preenchimento</summary>
              <form className="mt-2 space-y-2" action={botao}>{oculto("limpar")}<p>Para teste ou envio por engano: os dados e a selfie somem, sem registrar desistência. O cartão volta em branco, com o mesmo número e contra-senha.</p>
                <label className="flex items-center gap-2"><input type="checkbox" required /> Confirmo</label><button className="btn-danger-link">Apagar</button></form></details>)}
          {f.na_edicao ? <p className="text-sm"><Link href={`/${slug}/fichas/${edicao}`} className="btn-link">Desistência depois de aprovada: em Fichas dos neocampistas</Link> (quem edita pré-fichas).</p>
            : f.status === "DISPONIVEL"
            ? <form action={botao}>{oculto("excluir")}<button className="btn-danger-link">Excluir este cartão</button></form>
            : <form className="card p-4 space-y-3" action={botao}>{oculto("desistir")}<h2 className="font-semibold text-[var(--ink)]">Desistiu</h2><label className="block text-xs text-[var(--ink-soft)]/70 space-y-1">Motivo<input name="motivo" required maxLength={500} className="input text-sm w-full" /></label><button className="btn-danger-link">Registrar desistência</button></form>}
        </>)}
      </div>
    </div>
  );
}
