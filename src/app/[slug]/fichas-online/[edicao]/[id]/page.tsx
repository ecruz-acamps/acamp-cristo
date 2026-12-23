import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { ROTULOS, formatarSenha } from "@/lib/ficha-online.mjs";
import { acao } from "../../acoes";
import { Imprimir } from "../../imprimir";

const data = (s: string) => s.split("-").reverse().join("/");

export default async function Ficha({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string; id: string }>; searchParams: Promise<{ ok?: string; aviso?: string }>;
}) {
  const { slug, edicao, id } = await params;
  const { ok, aviso } = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (![edicao, id].every((x) => /^[0-9a-f-]{36}$/.test(x))) notFound();
  const [f] = await noContexto(contaId, acampamento.id, async (tx) => {
    const r = await tx`select f.numero, f.contra_senha, f.status, f.dados, f.termos_aceitos, f.enviada_em, f.aprovada_em, f.motivo_devolucao,
        n.nome as nucleo, e.numero as edicao_numero, e.encerrada_em, m.rotulo,
        exists (select 1 from app.ficha_selfie s where s.ficha_id = f.id) as selfie,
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
    ["Remédios", d.remedio === "sim" ? d.remedios : "Não toma"], ["Alergia", d.alergia], ["Restrição médica", d.restricao], ["Vício", d.vicio],
    ["Parente ou amigo", d.parente], ["Quem convidou", d.quemConvidou], ["Motivo", d.motivo],
    ...d.responsaveis.map((r: Record<string, string>, i: number): [string, string] => [`Responsável ${i + 1}`, `${r.nome} (${r.parentesco}) · ${r.telefone}`]),
    ["Assinatura digital", d.assinatura],
  ] : [];
  return (<>
    <p className="naoimprime"><Link href={base}>← Lista</Link></p>
    <h1>Ficha nº {f.numero}{d ? ` · ${d.nome}` : ""}</h1>
    <p>{acampamento.nome} · {f.edicao_numero}º {f.rotulo} · núcleo {f.nucleo} · <strong>{ROTULOS[f.status]}</strong></p>
    {ok && <p className="naoimprime"><strong>Salvo.</strong></p>}
    {aviso && <p className="erro naoimprime">{aviso}</p>}
    {f.motivo_devolucao && <p>Correção pedida: {f.motivo_devolucao}</p>}
    {f.selfie && <img className="selfie" src={`${base}/${id}/selfie`} alt={`Selfie da ficha ${f.numero}`} />}
    {d && (<><table><tbody>{linhas.map(([k, v]) => <tr key={k}><th>{k}</th><td>{String(v ?? "—")}</td></tr>)}</tbody></table>
      <h2>Termos aceitos</h2>{(f.termos_aceitos as string[]).map((t, i) => <p key={i}><small>{t}</small></p>)}
      <p><small>Enviada em {new Date(f.enviada_em).toLocaleString("pt-BR")}{f.aprovada_em ? ` · aprovada em ${new Date(f.aprovada_em).toLocaleString("pt-BR")}` : ""}</small></p></>)}
    <div className="naoimprime">
      {d && <p><Imprimir texto="Imprimir ou salvar em PDF" /></p>}
      {!f.encerrada_em && (<>
        {f.status === "ENVIADA" && (<>
          <form action={botao}>{oculto("aprovar")}<button>Aprovar e incluir na edição</button></form>
          <form className="col" action={botao}>{oculto("devolver")}<label>O que precisa corrigir<input name="motivo" required maxLength={500} /></label><button>Devolver</button></form></>)}
        {f.status !== "APROVADA" && (<><p>Contra-senha: <code>{formatarSenha(f.contra_senha)}</code></p>
          <form action={botao}>{oculto("senha")}<button>Trocar contra-senha (cartão perdido)</button></form></>)}
        {f.na_edicao ? <p><Link href={`/${slug}/fichas/${edicao}`}>Desistência depois de aprovada: em Fichas dos neocampistas</Link> (quem edita pré-fichas).</p>
          : f.status === "DISPONIVEL"
          ? <form action={botao}>{oculto("excluir")}<button>Excluir este cartão</button></form>
          : <form className="col" action={botao}>{oculto("desistir")}<h2>Desistiu</h2><label>Motivo<input name="motivo" required maxLength={500} /></label><button>Registrar desistência</button></form>}
      </>)}
    </div>
  </>);
}
