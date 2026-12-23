import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao } from "../acoes";

const MOTIVO: Record<string, string> = { cpf: "mesmo CPF", nome: "mesmo nome", celular: "mesmo celular" };

export default async function Triagem({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string }>; searchParams: Promise<{ ok?: string; aviso?: string }>;
}) {
  const { slug, edicao } = await params;
  const { ok, aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const editar = pode(permissoes, "quadrante.editar"), admin = pode(permissoes, "*");
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.servir_aberto, e.servir_codigo, e.servir_datas, m.rotulo from app.edicao e
      join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    if (!e) return null;
    return { e,
      setores: await tx`select id, nome from app.setor order by ordem, nome`,
      candidatos: await tx`select c.id, c.nome, c.cpf, c.dados, c.status, c.servo_id from app.candidato c
        where c.edicao_id = ${edicao} order by array_position(array['PENDENTE','APROVADO','RECUSADO'], c.status), c.enviado_em`,
      parecidas: await tx`select c.id as candidato, p.id::text, p.nome, app.geladeira_ate(p.id)::text as gelo, p.bloqueada_em,
          case when regexp_replace(coalesce(p.cpf,''), '[^0-9]', '', 'g') = c.cpf then 'cpf'
               when app.chave_local(p.nome) = app.chave_local(c.nome) then 'nome' else 'celular' end as motivo,
          (select string_agg(x.numero || 'º ' || m.rotulo || ' ' || t.nome, ', ') from app.servo s join app.edicao x on x.id = s.edicao_id
             join app.modalidade m on m.valor = x.modalidade join app.setor t on t.id = s.setor_id where s.pessoa_id = p.id) as historico
        from app.candidato c join app.pessoa p on regexp_replace(coalesce(p.cpf,''), '[^0-9]', '', 'g') = c.cpf
          or app.chave_local(p.nome) = app.chave_local(c.nome) or regexp_replace(coalesce(p.celular,''), '[^0-9]', '', 'g') = c.dados->>'celular'
        where c.edicao_id = ${edicao} and c.status = 'PENDENTE' order by 6`,
    };
  });
  if (!d) notFound();
  const h = await headers();
  const link = d.e.servir_codigo ? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/${slug}/servir/${d.e.servir_codigo}` : "";
  const botao = acao.bind(null, slug, edicao);
  const aberta = !d.e.encerrada_em;
  const oculto = (tipo: string, id: string) => (<><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="candidato" value={id} /></>);
  return (<>
    <p><Link href={`/${slug}/servos/${edicao}`}>← Quadrante</Link></p>
    <h1>Inscrição de servos · {d.e.numero}º {d.e.rotulo}</h1>
    {ok && <p><strong>Salvo.</strong></p>}
    {aviso && <p className="erro">{aviso}</p>}
    <p>{d.e.servir_aberto ? "Aberta." : "Fechada."} {link && <>Endereço: <a href={link}>{link}</a></>}</p>
    {editar && aberta && (<form action={botao}><input type="hidden" name="acao" value="config" />
      <input name="datas" defaultValue={d.e.servir_datas ?? ""} maxLength={80} placeholder="Datas (ex.: 10 a 12 de abril)" />{" "}
      <select name="aberto" defaultValue={d.e.servir_aberto ? "1" : "0"}><option value="1">Aberta</option><option value="0">Fechada</option></select> <button>Salvar</button></form>)}
    <h2>Inscritos ({d.candidatos.length})</h2>
    {d.candidatos.map((c) => {
      const parecidas = d.parecidas.filter((p) => p.candidato === c.id);
      const naoFez = c.dados.respostas.some((r: { titulo: string; valor: unknown }) => /fez algum acampamento/i.test(r.titulo) && r.valor === "Não");
      return (
        <details key={c.id}><summary>{c.nome} · {c.status === "APROVADO" && !c.servo_id ? "aprovado e depois retirado" : c.status.toLowerCase()}
          {!c.dados.disponivel && " · não pode nas datas"}{naoFez && <span className="erro"> · não fez acampamento</span>}
          {parecidas.some((p) => p.gelo || p.bloqueada_em) && <span className="erro"> · atenção</span>}</summary>
          <p>Celular {c.dados.celular} · CPF {c.cpf}{c.dados.casado ? ` · cônjuge: ${c.dados.conjugeNome} (${c.dados.conjugeCelular}), ${c.dados.conjugeCampista ? "campista" : "não campista"}` : ""}</p>
          <ul>{c.dados.respostas.map((r: { titulo: string; valor: string | string[] }, i: number) => <li key={i}>{r.titulo}: <strong>{[r.valor].flat().join(", ")}</strong></li>)}</ul>
          {editar && aberta && c.status === "PENDENTE" && (<>
            <form className="col" action={botao}>{oculto("aprovar", c.id)}
              <fieldset className="col"><legend>Quem é</legend>
                {parecidas.map((p) => (<label key={p.id} className="termo"><input type="radio" name="pessoa" value={p.id} defaultChecked={p.motivo === "cpf"} />
                  <span>{p.nome} ({MOTIVO[p.motivo]}){p.historico ? ` · ${p.historico}` : ""}{p.gelo && <span className="erro"> · na geladeira</span>}{p.bloqueada_em && <span className="erro"> · bloqueada</span>}</span></label>))}
                <label className="termo"><input type="radio" name="pessoa" value="" defaultChecked={!parecidas.length} /> Cadastrar como pessoa nova</label>
                {parecidas.length > 0 && <label className="termo"><input type="checkbox" name="homonimo" value="1" /> Se nova: é outra pessoa</label>}
              </fieldset>
              <label>Setor<select name="setor" required><option value="">Escolha</option>{d.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
              {admin && <label>Liberação, se precisar (quem autorizou)<input name="autorizou" maxLength={150} /></label>}
              <button>Aprovar e colocar no quadrante</button></form>
            <form action={botao}>{oculto("recusar", c.id)}<button>Recusar</button></form></>)}
          {editar && aberta && (c.status === "RECUSADO" || (c.status === "APROVADO" && !c.servo_id)) && <form action={botao}>{oculto("reabrir", c.id)}<button>Voltar para pendente</button></form>}
        </details>);
    })}
    {!d.candidatos.length && <p>Ninguém se inscreveu ainda.</p>}
  </>);
}
