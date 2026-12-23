import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { carregar, SETOR } from "@/lib/evang-dados";
import { pode } from "@/lib/permissoes.mjs";
import { Imprimir } from "../../fichas-online/imprimir";
import { acao, acaoCidade } from "../acoes";

export default async function Evangelizacao({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string }>; searchParams: Promise<{ aviso?: string }>;
}) {
  const { slug, edicao } = await params;
  const { aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.evang_fechada, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e, ...(await carregar(tx, edicao)) } : null;
  });
  if (!d) notFound();
  const editar = pode(permissoes, "quadrante.editar") && !d.e.encerrada_em;
  const mexer = editar && !d.e.evang_fechada;
  const enviar = acao.bind(null, slug, edicao);
  const botao = (tipo: string, texto: string, id = "") => (
    <form action={enviar} className="naoimprime" style={{ display: "inline" }}><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="id" value={id} /><button>{texto}</button> </form>);
  const mover = (tipo: string, id: string | number, atual: string | null) => mexer && (
    <form action={enviar} className="naoimprime" style={{ display: "inline" }}><input type="hidden" name="acao" value={tipo} /><input type="hidden" name="id" value={id} />
      <select name="equipe" defaultValue={atual ?? ""} aria-label="Equipe"><option value="">sem equipe</option>{d.equipes.map((q) => <option key={q.id} value={q.id}>{q.nome}</option>)}</select> <button>Mover</button></form>);
  const servo = (s: (typeof d.servos)[number]) => (
    <li key={s.id}>{s.nome}{s.funcao !== "INTEGRANTE" && ` (${s.funcao.toLowerCase()})`} · {s.celular ?? "sem telefone"} · {s.cidade ?? "sem cidade"}{s.tem_carro && " · com carro"}
      {mexer && (<div className="naoimprime">
        <form action={enviar} style={{ display: "inline" }}><input type="hidden" name="acao" value="carro" /><input type="hidden" name="id" value={s.id} />
          <input type="hidden" name="carro" value={s.tem_carro ? "0" : "1"} /><button>{s.tem_carro ? "Tirar carro" : "Tem carro"}</button></form>{" "}
        {mover("membro", s.id, s.equipe_id)}</div>)}</li>);
  const casa = (c: (typeof d.casas)[number] & { situacao?: string }) => (
    <li key={c.id}><strong>{c.numero ? `${c.numero}. ` : ""}{c.nome}</strong>{!c.pago && " (pagamento pendente)"}{c.fixada && <span className="naoimprime"> · fixada</span>}
      <br />{[c.endereco, c.bairro, c.cidade].filter(Boolean).join(" · ")} · {c.telefone}
      {c.situacao === "IMPEDIDA" && <span className="erro"> · há servo da mesma cidade na equipe</span>}
      {mexer && <div className="naoimprime">{mover("casa", c.id, c.equipe_id)}</div>}</li>);
  const semEquipe = d.servos.filter((s) => !s.equipe_id), soltas = d.casas.filter((c) => !c.equipe_id);
  return (<>
    <p className="naoimprime"><Link href={`/${slug}/servos/${edicao}`}>← Quadrante</Link> · <Link href={`/${slug}/evangelizacao/cidades`}>Cidades vizinhas</Link></p>
    <h1>Evangelização · {d.e.numero}º {d.e.rotulo}</h1>
    {aviso && <p className="erro">{aviso}</p>}
    <p>{d.servos.length} servos · {d.equipes.length} equipes · {d.casas.length} casas{d.e.evang_fechada && " · distribuição fechada"}</p>
    {!d.cidades.length && <p className="erro">Cadastre as <Link href={`/${slug}/evangelizacao/cidades`}>cidades</Link> antes de sugerir equipes.</p>}
    <div className="naoimprime">
      {mexer && (<>{botao("sugerir", "Sugerir equipes")}{botao("criar", "Nova equipe")}{botao("sortear", "Sortear casas")}{botao("fechar", "Fechar distribuição")}</>)}
      {editar && d.e.evang_fechada && pode(permissoes, "*") && botao("reabrir", "Reabrir distribuição")}
      {" "}<Imprimir />
    </div>
    {mexer && d.equipes.length > 0 && <details className="naoimprime"><summary>Desfazer tudo</summary>{botao("desfazer", "Apagar todas as equipes e casas")}</details>}
    {mexer && d.desconhecidas.length > 0 && d.cidades.length > 0 && (<div className="naoimprime"><h2>Cidades não reconhecidas</h2>
      {d.desconhecidas.map((t) => (<form key={t} action={acaoCidade.bind(null, slug)}>
        <input type="hidden" name="acao" value="apelido" /><input type="hidden" name="texto" value={t} /><input type="hidden" name="volta" value={edicao} />
        “{t}” é <select name="cidade" required aria-label={`Cidade para ${t}`}><option value="">—</option>{d.cidades.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select> <button>Associar</button></form>))}</div>)}
    {d.equipes.map((q) => (<section key={q.id} className="equipe">
      <h2>{q.nome} <small>({q.casas.length} casas{q.cota > 0 && `, cota ${q.cota}`})</small></h2>
      {q.avisos.length > 0 && <p className="erro">{q.avisos.join(" · ")}</p>}
      {q.limite > 0 && q.casas.length > q.limite && <p className="erro">acima da cota</p>}
      <ul>{q.membros.map(servo)}</ul>
      <ol>{q.casas.map(casa)}</ol>
      {mexer && botao("apagar", "Apagar equipe", q.id)}
    </section>))}
    <div className="naoimprime">
      {semEquipe.length > 0 && (<><h2>Servos sem equipe</h2><ul>{semEquipe.map(servo)}</ul></>)}
      {soltas.length > 0 && (<><h2>Casas sem equipe</h2><ul>{soltas.map(casa)}</ul></>)}
    </div>
    {!d.servos.length && <p>Nenhum servo no setor {SETOR}.</p>}
  </>);
}
