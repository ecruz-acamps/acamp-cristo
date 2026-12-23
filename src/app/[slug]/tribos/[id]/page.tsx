import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { acao } from "../acoes";

export default async function Tribos({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string; sobrou?: string }>;
}) {
  const { slug, id } = await params;
  const { erro, sobrou } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, "prefichas.ver");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e,
      tribos: await tx`select id, nome, cor from app.tribo order by nome`,
      pessoas: await tx`select f.id::text, f.nome_completo as nome, p.tribo_id from app.participacao p
        join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${id} order by f.nome_completo`,
      // vazio para quem não tem acesso ao quadrante
      lideres: await tx`select s.id, ps.nome, l.tribo_id from app.servo s join app.setor x on x.id = s.setor_id
        join app.pessoa ps on ps.id = s.pessoa_id left join app.tribo_lider l on l.servo_id = s.id
        where s.edicao_id = ${id} and s.status = 'ATIVO' and x.nome = 'LÍDERES' order by ps.nome`,
      separacoes: await tx`select id, ficha_a::text as a, ficha_b::text as b, servo_id from app.separacao where edicao_id = ${id}`,
    };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "prefichas.editar") && !d.e.encerrada_em;
  const enviar = acao.bind(null, slug, id);
  const nome = (ficha: string) => d.pessoas.find((p) => p.id === ficha)?.nome ?? "?";
  const lider = (servo: string) => d.lideres.find((l) => l.id === servo);
  const furadas = d.separacoes.filter((s) => {
    const t = d.pessoas.find((p) => p.id === s.a)?.tribo_id;
    return t && t === (s.b ? d.pessoas.find((p) => p.id === s.b)?.tribo_id : lider(s.servo_id)?.tribo_id);
  });
  const texto = (s: (typeof d.separacoes)[number]) => `${nome(s.a)} e ${s.b ? nome(s.b) : `o(a) líder ${lider(s.servo_id)?.nome ?? "(sem acesso ao quadrante)"}`}`;
  const semTribo = d.pessoas.filter((p) => !p.tribo_id);
  return (<>
    <p><Link href={`/${slug}/edicoes/${id}`}>← Edição</Link></p>
    <h1>Tribos · {d.e.numero}º {d.e.rotulo}</h1>
    {erro && <p className="erro">Não foi possível aplicar.</p>}
    {sobrou && <p className="erro">{Number(sobrou)} pessoa(s) ficaram sem tribo porque as travas não deixaram lugar. Ajuste à mão.</p>}
    {furadas.map((s) => <p key={s.id} className="erro">Atenção: {texto(s)} estão na mesma tribo. Troque um deles.</p>)}
    {editar && semTribo.length > 0 && (<form action={enviar}><input type="hidden" name="acao" value="sortear" />
      <button>Sortear {semTribo.length} sem tribo</button></form>)}
    {d.tribos.map((t) => {
      const membros = d.pessoas.filter((p) => p.tribo_id === t.id);
      return (<section key={t.id}>
        <h2><span className="cor" style={{ background: t.cor }} /> {t.nome} ({membros.length})</h2>
        <p>Líderes: {d.lideres.filter((l) => l.tribo_id === t.id).map((l) => (
          <span key={l.id}>{l.nome}{editar && (<form action={enviar} style={{ display: "inline" }}><input type="hidden" name="acao" value="tirarlider" />
            <input type="hidden" name="servo" value={l.id} /> <button>Tirar</button></form>)} </span>))}</p>
        <p>{membros.map((p) => p.nome).join(", ") || "ninguém"}</p>
      </section>);
    })}
    {semTribo.length > 0 && <p>Sem tribo: {semTribo.map((p) => p.nome).join(", ")}</p>}
    {editar && (<>
      <h2>Líder de tribo</h2>
      <form action={enviar}><input type="hidden" name="acao" value="lider" />
        <select name="servo" required><option value="">Servo do setor Líderes</option>{d.lideres.filter((l) => !l.tribo_id).map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>{" "}
        <select name="tribo" required><option value="">Tribo</option>{d.tribos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>{" "}
        <button>Definir</button></form>
      <h2>Travas de separação</h2>
      <form action={enviar}><input type="hidden" name="acao" value="separar" />
        <select name="ficha" required><option value="">Campista</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select> não pode ficar com{" "}
        <select name="alvo" required><option value="">Selecione</option>
          <optgroup label="Campistas">{d.pessoas.map((p) => <option key={p.id} value={`ficha:${p.id}`}>{p.nome}</option>)}</optgroup>
          <optgroup label="Líderes">{d.lideres.map((l) => <option key={l.id} value={`lider:${l.id}`}>{l.nome}</option>)}</optgroup></select>{" "}
        <button>Criar trava</button></form>
    </>)}
    <ul>{d.separacoes.map((s) => <li key={s.id}>{texto(s)}{editar && (<form action={enviar} style={{ display: "inline" }}>
      <input type="hidden" name="acao" value="desfazer" /><input type="hidden" name="id" value={s.id} /> <button>Remover</button></form>)}</li>)}</ul>
    {editar && semTribo.length < d.pessoas.length && (<form action={enviar}><input type="hidden" name="acao" value="limpar" />
      <label><input type="checkbox" name="confirmo" required /> Tirar todos das tribos para refazer o sorteio</label> <button>Limpar tribos</button></form>)}
  </>);
}
