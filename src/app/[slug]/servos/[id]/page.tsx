import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao } from "../acoes";

const FUNCOES = ["COORDENADOR", "AUXILIAR", "APOIO", "INTEGRANTE"];
const CAMISETAS = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"];

export default async function Quadrante({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug, id } = await params;
  const busca = await searchParams;
  const { erro, regra } = busca;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar", "quadrante.setor"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const podeEditar = pode(permissoes, "quadrante.editar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return {
      e,
      setores: await tx`select id, nome from app.setor order by ordem, nome`,
      servos: await tx`select s.id, s.setor_id, s.funcao, s.status, s.confirmado, s.motivo, p.nome, p.celular, p.camiseta,
          case when q.setor_id = s.setor_id and q.vezes >= 2 then q.vezes end as repetido,
          case when s.status = 'ATIVO' and ${!e.encerrada_em} then (select string_agg(i.texto, ' ') from app.impedimentos(p.id, s.edicao_id) i) end as impedimento
        from app.servo s join app.pessoa p on p.id = s.pessoa_id left join app.setor_seguido() q on q.pessoa_id = p.id
        where s.edicao_id = ${id}
        order by array_position(array['COORDENADOR','AUXILIAR','APOIO','INTEGRANTE'], s.funcao), p.nome`,
      pessoas: podeEditar ? await tx`select p.id::text, p.nome || coalesce(' (' || q.vezes || 'x seguidas em ' || q.setor || ')', '') as nome from app.pessoa p
          left join (select x.pessoa_id, x.vezes, t.nome as setor from app.setor_seguido() x join app.setor t on t.id = x.setor_id where x.vezes >= 2) q on q.pessoa_id = p.id
          where p.bloqueada_em is null and not exists (select 1 from app.servo s where s.pessoa_id = p.id and s.edicao_id = ${id})
        union all select 'f:' || f.id, f.nome_completo || ' (ex-campista)' from app.pre_ficha f
          where f.status = 'participou' and not exists (select 1 from app.pessoa p where p.pre_ficha_id = f.id)
        order by 2` : [],
    };
  });
  if (!d) notFound();
  const aberta = !d.e.encerrada_em, editar = podeEditar && aberta;
  const marcar = aberta && (podeEditar || pode(permissoes, "quadrante.setor"));
  const enviar = acao.bind(null, slug, id);
  const Oculto = ({ tipo, servo }: { tipo: string; servo: string }) => (<><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="id" value={servo} /></>);
  const opcoesSetor = d.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>);
  const ativos = d.servos.filter((s) => s.status === "ATIVO");
  return (<>
    <p><Link href={`/${slug}/servos`}>← Edições</Link></p>
    <h1>{d.e.numero}º {d.e.rotulo}</h1>
    {(podeEditar || pode(permissoes, "quadrante.ver")) && <p><Link href={`/${slug}/formacao/${id}`}>Formações e pagamentos</Link> · <Link href={`/${slug}/escala/${id}`}>Cerco de Jericó</Link> · <Link href={`/${slug}/inscricoes/${id}`}>Inscrição de servos</Link> · <Link href={`/${slug}/evangelizacao/${id}`}>Evangelização</Link></p>}
    <p>{ativos.length} servos ativos · {ativos.filter((s) => s.confirmado).length} confirmados{!aberta && " · encerrada"}</p>
    <p><small>Camisetas: {CAMISETAS.map((c) => [c, ativos.filter((s) => s.camiseta === c).length] as const).filter(([, n]) => n).map(([c, n]) => `${c}: ${n}`).join(" · ") || "nenhuma informada"}</small></p>
    {erro && <p className="erro">Não foi possível aplicar. Recusa e desistência exigem o motivo; cada pessoa serve em um só setor.</p>}
    {regra && (<div className="erro"><p>{regra}</p>
      {pode(permissoes, "*") && busca.acao && (busca.pessoa || busca.id) && (
        <form action={enviar}>
          {["acao", "pessoa", "id", "setor", "funcao", "resposta"].map((k) => busca[k] ? <input key={k} type="hidden" name={k} value={busca[k]} /> : null)}
          <input name="autorizou" required minLength={3} maxLength={150} placeholder="Quem autorizou" /> <button>Liberar e aplicar</button>
          <br /><small>A liberação vale para geladeira e liderança anterior; neocampista não pode ser liberado.</small></form>)}</div>)}
    {d.setores.map((setor) => {
      const lista = d.servos.filter((s) => s.setor_id === setor.id);
      if (!lista.length) return null;
      return (<section key={setor.id}>
        <h2>{setor.nome} ({lista.filter((s) => s.status === "ATIVO").length})</h2>
        {lista.map((s) => (
          <details key={s.id}>
            <summary>{s.nome} · {s.funcao.toLowerCase()} · {s.status !== "ATIVO" ? s.status.toLowerCase() : s.confirmado ? "confirmado" : "a chamar"}{s.camiseta ? ` · ${s.camiseta}` : ""}{s.impedimento ? <span className="erro"> · impedimento</span> : null}{s.repetido ? <span className="erro"> · {s.repetido}x seguidas neste setor</span> : null}</summary>
            {s.impedimento && <p className="erro">{s.impedimento}</p>}
            <p>{s.celular ?? "sem telefone"}{s.motivo ? ` · motivo: ${s.motivo}` : ""}</p>
            {marcar && (<>
              <form action={enviar}><Oculto tipo="resposta" servo={s.id} />
                <select name="resposta" defaultValue={s.status !== "ATIVO" ? s.status : s.confirmado ? "SIM" : "AGUARDANDO"}>
                  <option value="AGUARDANDO">A chamar</option><option value="SIM">Disse sim</option><option value="RECUSOU">Disse não</option><option value="DESISTIU">Desistiu</option></select>{" "}
                <input name="motivo" placeholder="Motivo (não / desistiu)" /> <button>Salvar resposta</button></form>
              <form action={enviar}><Oculto tipo="camiseta" servo={s.id} />
                <select name="camiseta" defaultValue={s.camiseta ?? ""}><option value="">Camiseta</option>{CAMISETAS.map((c) => <option key={c}>{c}</option>)}</select>{" "}
                <button>Salvar camiseta</button></form>
            </>)}
            {editar && (<>
              <form action={enviar}><Oculto tipo="cargo" servo={s.id} />
                <select name="setor" defaultValue={s.setor_id}>{opcoesSetor}</select>{" "}
                <select name="funcao" defaultValue={s.funcao}>{FUNCOES.map((f) => <option key={f}>{f}</option>)}</select> <button>Mudar</button></form>
              <form action={enviar}><Oculto tipo="retirar" servo={s.id} /><button>Retirar do quadrante</button></form>
            </>)}
          </details>
        ))}
      </section>);
    })}
    {!d.servos.length && <p>Nenhum servo para mostrar.</p>}
    {editar && (<>
      <h2>Adicionar servo</h2>
      <p><Link href={`/${slug}/pessoas`}>Cadastrar com telefone e outros dados</Link></p>
      <form className="col" action={enviar}><input type="hidden" name="acao" value="incluir" />
        <label>Pessoa já cadastrada<select name="pessoa"><option value="">— nova pessoa —</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label>Ou nome da nova pessoa<input name="nome" maxLength={200} /></label>
        <label>Setor<select name="setor">{opcoesSetor}</select></label>
        <label>Função<select name="funcao" defaultValue="INTEGRANTE">{FUNCOES.map((f) => <option key={f}>{f}</option>)}</select></label>
        <button>Adicionar</button></form>
    </>)}
  </>);
}
