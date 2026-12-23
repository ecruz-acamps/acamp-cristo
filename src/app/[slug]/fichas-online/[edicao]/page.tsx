import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { ROTULOS, formatarSenha } from "@/lib/ficha-online.mjs";
import { acao } from "../acoes";

export default async function Lista({ params, searchParams }: {
  params: Promise<{ slug: string; edicao: string }>; searchParams: Promise<{ ok?: string; aviso?: string }>;
}) {
  const { slug, edicao } = await params;
  const { ok, aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const gestor = pode(permissoes, "prefichas.editar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.encerrada_em, e.ficha_aberta, e.ficha_codigo, m.rotulo from app.edicao e
      join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e,
      nucleos: await tx`select id, nome from app.nucleo where app.ficha_pode(id) order by nome`,
      fichas: await tx`select f.id, f.numero, f.contra_senha, f.status, f.dados->>'nome' as nome, n.nome as nucleo from app.ficha_online f
        join app.nucleo n on n.id = f.nucleo_id where f.edicao_id = ${edicao} order by f.numero`,
    } : null;
  });
  if (!d) notFound();
  const h = await headers();
  const link = d.e.ficha_codigo ? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/${slug}/ficha/${d.e.ficha_codigo}` : "";
  const base = `/${slug}/fichas-online/${edicao}`;
  const contar = (s: string) => d.fichas.filter((f) => f.status === s).length;
  const botao = acao.bind(null, slug, edicao);
  const aberta = !d.e.encerrada_em;
  return (<>
    <p><Link href={`/${slug}/fichas-online`}>← Fichas online</Link></p>
    <h1>Fichas online · {d.e.numero}º {d.e.rotulo}</h1>
    {ok && <p><strong>Salvo.</strong></p>}
    {aviso && <p className="erro">{aviso}</p>}
    <p>{d.e.ficha_aberta ? "Aberta." : "Fechada."} {link && <>Endereço para preencher: <a href={link}>{link}</a></>}</p>
    {gestor && aberta && (<form action={botao}><button name="acao" value={d.e.ficha_aberta ? "fechar" : "abrir"}>{d.e.ficha_aberta ? "Fechar ficha online" : "Abrir ficha online"}</button></form>)}
    {gestor && aberta && (<><h2>Criar cartões</h2>
      <form action={botao}><input type="hidden" name="acao" value="faixa" />
        <select name="nucleo" required><option value="">Núcleo</option>{d.nucleos.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}</select>{" "}
        <input name="de" inputMode="numeric" placeholder="de" size={5} required />{" "}<input name="ate" inputMode="numeric" placeholder="até" size={5} required />{" "}
        <button>Criar</button></form>
      {!d.nucleos.length && <p><small>Cadastre os núcleos antes de criar cartões.</small></p>}</>)}
    <h2>Cartões</h2>
    <p>{d.fichas.length} no total · {contar("DISPONIVEL")} não preenchidas · {contar("ENVIADA")} aguardando o núcleo · {contar("DEVOLVIDA")} devolvidas · {contar("APROVADA")} aprovadas</p>
    {d.fichas.length > 0 && <p><Link href={`${base}/cartoes`}>Imprimir cartões</Link></p>}
    <table><thead><tr><th>Nº</th><th>Contra-senha</th><th>Nome</th><th>Situação</th></tr></thead><tbody>{d.fichas.map((f) => (
      <tr key={f.id}><td><Link href={`${base}/${f.id}`}>{f.numero}</Link></td><td><code>{formatarSenha(f.contra_senha)}</code></td>
        <td>{f.nome ?? "—"}<br /><small>{f.nucleo}</small></td><td>{f.status === "ENVIADA" ? <strong>{ROTULOS[f.status]}</strong> : ROTULOS[f.status]}</td></tr>))}</tbody></table>
    {!d.fichas.length && <p>{gestor ? "Nenhum cartão criado." : "Nenhum cartão para os seus núcleos."}</p>}
  </>);
}
