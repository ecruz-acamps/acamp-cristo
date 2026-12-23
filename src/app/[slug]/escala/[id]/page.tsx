import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { HORAS, faixa } from "@/lib/cerco.mjs";
import { acao } from "../acoes";

export default async function Escala({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string }>;
}) {
  const { slug, id } = await params;
  const { erro } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.cerco_aberto, e.cerco_max, e.cerco_codigo, m.rotulo
      from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${id}`;
    if (!e) return null;
    return { e, servos: await tx`select s.id, s.cerco_hora, p.nome, t.nome as setor from app.servo s
      join app.pessoa p on p.id = s.pessoa_id join app.setor t on t.id = s.setor_id
      where s.edicao_id = ${id} and s.status = 'ATIVO' order by p.nome` };
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const enviar = acao.bind(null, slug, id);
  const sem = d.servos.filter((s) => s.cerco_hora === null);
  return (<>
    <p><Link href={`/${slug}/servos/${id}`}>← Quadrante</Link></p>
    <h1>Cerco de Jericó · {d.e.numero}º {d.e.rotulo}</h1>
    {erro && <p className="erro">Não foi possível aplicar.</p>}
    {editar && (<>
      <form action={enviar}><input type="hidden" name="acao" value="config" />
        <label><input type="checkbox" name="aberto" defaultChecked={d.e.cerco_aberto} /> Inscrições abertas</label>{" "}
        <label>Vagas por hora <input name="max" type="number" min={1} max={500} required defaultValue={d.e.cerco_max} /></label>{" "}
        <button>Salvar</button></form>
      {d.e.cerco_codigo && (<form action={enviar}><input type="hidden" name="acao" value="novolink" />
        <p>Link para os servos: <Link id="link-cerco" href={`/${slug}/cerco/${d.e.cerco_codigo}`}>/{slug}/cerco/{d.e.cerco_codigo}</Link>{" "}
        <button>Trocar o link</button></p></form>)}
    </>)}
    <p>{d.servos.length - sem.length} de {d.servos.length} servos com horário · {HORAS.filter((h) => !d.servos.some((s) => s.cerco_hora === h)).length} horas sem ninguém</p>
    <table><tbody>{HORAS.map((h) => {
      const nomes = d.servos.filter((s) => s.cerco_hora === h);
      return <tr key={h}><th>{faixa(h)}</th><td>{nomes.length}/{d.e.cerco_max}</td><td>{nomes.map((s) => `${s.nome} (${s.setor})`).join(", ") || <span className="erro">ninguém</span>}</td></tr>;
    })}</tbody></table>
    {editar && d.servos.length > 0 && (<>
      <h2>Definir horário de um servo</h2>
      <form action={enviar}><input type="hidden" name="acao" value="hora" />
        <select name="servo">{d.servos.map((s) => <option key={s.id} value={s.id}>{s.nome}{s.cerco_hora !== null ? ` (${faixa(s.cerco_hora)})` : ""}</option>)}</select>{" "}
        <select name="hora"><option value="">Sem horário</option>{HORAS.map((h) => <option key={h} value={h}>{faixa(h)}</option>)}</select>{" "}
        <button>Aplicar</button></form>
    </>)}
    {sem.length > 0 && (<><h2>Sem horário ({sem.length})</h2><p>{sem.map((s) => s.nome).join(", ")}</p></>)}
  </>);
}
