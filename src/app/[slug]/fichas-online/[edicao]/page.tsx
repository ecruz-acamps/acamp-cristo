import { Aviso, Tabela, TD, Titulo } from "../../../ui";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { pode } from "@/lib/permissoes.mjs";
import { ROTULOS, formatarSenha } from "@/lib/ficha-online.mjs";
import { acao } from "../acoes";
import { CopiarCartao } from "../copiar";
import { mensagemCartao } from "@/lib/cartao.mjs";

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
    return e ? { e, modelo: (await tx`select mensagem_cartao from app.acampamento`)[0]?.mensagem_cartao as string | null,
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
  return (
    <div data-tela>
      <Link href={`/${slug}/fichas-online`} className="btn-link text-sm">← Fichas online</Link>
      <Titulo texto="Fichas online" sub={`${d.e.numero}º ${d.e.rotulo} · ${d.e.ficha_aberta ? "aberta" : "fechada"}`}>
        {gestor && aberta && <form action={botao}><button name="acao" value={d.e.ficha_aberta ? "fechar" : "abrir"} className="btn-primary px-4 py-2 text-sm">{d.e.ficha_aberta ? "Fechar ficha online" : "Abrir ficha online"}</button></form>}
      </Titulo>
      <Aviso erro={!!aviso}>{aviso ?? (ok ? "Salvo." : null)}</Aviso>
      {link && <div className="card p-4 mb-4 text-sm break-all">Endereço para preencher: <a href={link} className="btn-link">{link}</a></div>}
      {gestor && aberta && (
        <form action={botao} className="card p-4 mb-4 flex flex-wrap items-center gap-2"><input type="hidden" name="acao" value="faixa" />
          <span className="text-sm font-medium text-[var(--ink)] mr-1">Criar cartões</span>
          <select name="nucleo" required className="input text-sm !w-auto"><option value="">Núcleo</option>{d.nucleos.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}</select>
          <input name="de" inputMode="numeric" placeholder="de" required className="input text-sm w-20" />
          <input name="ate" inputMode="numeric" placeholder="até" required className="input text-sm w-20" />
          <button className="qd-btn-ghost text-sm">Criar</button>
          {!d.nucleos.length && <span className="text-xs text-[var(--signal)]">Cadastre os núcleos antes de criar cartões.</span>}
        </form>)}
      <p className="mb-3 text-sm text-[var(--ink-soft)]">{d.fichas.length} no total · {contar("DISPONIVEL")} não preenchidas · {contar("ENVIADA")} aguardando o núcleo · {contar("DEVOLVIDA")} devolvidas · {contar("APROVADA")} aprovadas
        {d.fichas.length > 0 && <> · <Link href={`${base}/cartoes`} className="btn-link">Imprimir cartões</Link></>}</p>
      <Tabela colunas={["Nº", "Contra-senha", "Nome", "Situação"]}>
        {d.fichas.map((f) => <tr key={f.id}><td className={TD}><Link href={`${base}/${f.id}`} className="btn-link">{f.numero}</Link></td>
          <td className={`${TD} font-mono`}>{formatarSenha(f.contra_senha)}
            {f.status === "DISPONIVEL" && aberta && link && <CopiarCartao texto={mensagemCartao(d.modelo, { acampamento: acampamento.nome, missao: `${d.e.numero}º ${d.e.rotulo}`, numero: f.numero, contra_senha: formatarSenha(f.contra_senha), link })} />}</td>
          <td className={TD}>{f.nome ?? "—"}<div className="text-xs text-[var(--ink-soft)]/60">{f.nucleo}</div></td>
          <td className={`${TD} ${f.status === "ENVIADA" ? "font-bold" : ""}`}>{ROTULOS[f.status]}</td></tr>)}
        {!d.fichas.length && <tr><td colSpan={4} className={`${TD} text-[var(--ink-soft)]/60`}>{gestor ? "Nenhum cartão criado." : "Nenhum cartão para os seus núcleos."}</td></tr>}
      </Tabela>
    </div>
  );
}
