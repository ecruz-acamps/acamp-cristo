import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { CAMPOS, ESTADOS_CIVIS, SEXOS, STATUS } from "@/lib/prefichas.mjs";
import { podeAgirNaFila } from "@/lib/permissoes.mjs";
import { acao } from "./acoes";
import { certidao, trocarModalidade } from "./modalidade-acoes";
import { LinkAcesso } from "./link-acesso";
import { acaoConta } from "./conta-acoes";
import { Conjuge, carregarCasal } from "./conjuge";
import { CampoFoto } from "../../../foto-campo";
import { acaoFoto } from "./foto-acoes";
import { Aviso, Tabela, TD, Titulo } from "../../../ui";

export default async function Ficha({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ erro?: string; aviso?: string }>;
}) {
  const { slug, id } = await params;
  const { erro, aviso } = await searchParams;
  const { contaId, acampamento, permissoes } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) notFound();
  const { f, historico, casal, conta } = await noContexto(contaId, acampamento.id, async (tx) => ({
    casal: await carregarCasal(tx, id),
    conta: (await tx`select * from app.part_equipe(${id})`)[0],
    f: (await tx`select f.*, f.data_nascimento::text as nascimento,
      (select posicao from app.posicoes() x where x.id = f.id) as posicao,
      (select (extract(epoch from atualizada_em))::bigint::text from app.foto_pre_ficha x where x.pre_ficha_id = f.id) as foto from app.pre_ficha f where id = ${id}`)[0],
    historico: await tx`select id, em, tipo, texto, autor from app.pre_ficha_historico where pre_ficha_id = ${id} order by em desc`,
  }));
  if (!f) notFound();
  const tudo: Record<string, string> = { ...f.dados, ...f, data_nascimento: f.nascimento };
  // valores internos viram os rótulos do formulário
  const rotulos: Record<string, [string, string][]> = { estado_civil: ESTADOS_CIVIS, sexo: SEXOS, modalidade: (casal?.modalidades ?? []).map((m) => [m.valor, m.rotulo]) };
  const texto = (c: string, v: string) => rotulos[c]?.find(([x]) => x === v)?.[1]
    ?? (v === "sim" ? "Sim" : v === "nao" ? "Não" : c === "data_nascimento" ? v.split("-").reverse().join("/") : v);
  const th = "text-left align-top px-4 py-2 w-56 font-medium text-[var(--ink-soft)]/70";
  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto={f.nome_completo} sub={`${(STATUS as Record<string, string>)[f.status]}${f.posicao ? ` · posição ${f.posicao}` : ""}`}>
        <Link href={`/${slug}/prefichas/${id}/imprimir`} className="qd-btn qd-btn-ghost text-sm">Imprimir</Link>
        <Link href={`/${slug}/prefichas`} className="qd-btn qd-btn-ghost text-sm">← Fila</Link>
      </Titulo>
      {erro && <Aviso erro>{erro === "foto" ? "Não foi possível salvar a foto. Escolha outra imagem." : erro === "casal" ? "Não foi possível aplicar. Atualize a página e confira os dados." : "Não aplicado. Recusa e fim da fila exigem comentário e a pessoa na fila; para retirar, escreva a justificativa (pelo menos 10 letras)."}</Aviso>}
      {f.status === "retirado" && <Aviso erro>Retirada da fila. A justificativa está no histórico. Para voltar à fila, mude o status para Aguardando.</Aviso>}
      {aviso && <Aviso erro>{aviso}</Aviso>}
      {podeAgirNaFila(permissoes) && (
        <div className="card p-4 mb-6">
          <form className="flex flex-wrap gap-2 text-sm" action={acao.bind(null, slug, id)}>
            <select name="acao" aria-label="O que fazer" className="input w-56"><option value="observacao">Anotar observação</option><option value="status">Mudar status</option>
              <option value="recusa">Registrar recusa do chamado</option><option value="fim_da_fila">Mover para o fim da fila</option>
              {!["retirado", "participou"].includes(f.status) && <option value="retirar">Retirar da fila (com justificativa)</option>}</select>
            <select name="status" aria-label="Status" defaultValue={f.status} className="input w-44">{Object.entries(STATUS).filter(([v]) => v !== "retirado" || f.status === v).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
            <input name="texto" placeholder="Comentário ou motivo" maxLength={1000} className="input flex-1 min-w-48" />
            <button className="btn-primary px-4 py-2">Aplicar</button>
          </form>
          <form action={trocarModalidade.bind(null, slug, id, "ficha")} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span>Modalidade</span>
            <select name="modalidade" aria-label="Modalidade" defaultValue={f.modalidade} className="input !w-44">
              {(casal?.modalidades ?? []).map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}</select>
            <button className="qd-btn qd-btn-ghost">Alterar modalidade</button>
          </form>
          <form action={certidao.bind(null, slug, id)} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span>Certidão de casamento</span>
            <input type="file" name="certidao" accept="application/pdf,image/jpeg,image/png" aria-label="Arquivo da certidão" />
            <button name="acao" value="anexar" className="qd-btn qd-btn-ghost">{casal?.f.certidao ? "Substituir" : "Anexar"}</button>
            {casal?.f.certidao && <button name="acao" value="remover" className="btn-danger-link">Excluir certidão</button>}
          </form>
          <LinkAcesso slug={slug} id={id} />
        </div>
      )}
      {conta && (
        <div className="card p-4 mb-6 flex flex-wrap items-center gap-3 text-sm">
          <span>{conta.vinculada ? "Conta do participante" : "Há uma conta com o mesmo CPF"}: <strong>{conta.email}</strong>
            {conta.email !== String(f.email).toLowerCase() && " (e-mail diferente do da pré-ficha: confirme com a pessoa)"}</span>
          <form action={acaoConta.bind(null, slug, id)} className="flex gap-3">
            <button name="acao" value={conta.vinculada ? "desvincular" : "vincular"} className="btn-link">{conta.vinculada ? "Desvincular" : "Vincular a esta pré-ficha"}</button>
            <button name="acao" value="excluir" className="btn-danger-link">Excluir a conta</button>
          </form>
        </div>)}
      {(f.foto || podeAgirNaFila(permissoes)) && (
        <div className="card p-4 mb-6 flex flex-wrap items-start gap-4 text-sm">
          {f.foto ? <img src={`/${slug}/prefichas/${id}/foto?v=${f.foto}`} alt={`Foto de ${f.nome_completo}`} width={96} height={128} className="rounded-lg object-cover ring-1 ring-black/10" />
            : <p className="text-[var(--ink-soft)]/70">Sem foto.</p>}
          {podeAgirNaFila(permissoes) && (<div className="space-y-2">
            <form action={acaoFoto.bind(null, slug, id)} className="flex flex-wrap items-end gap-2"><CampoFoto rotulo={f.foto ? "Trocar a foto " : "Enviar foto "} required /><button className="btn-primary px-4 py-2">Salvar foto</button></form>
            {f.foto && <form action={acaoFoto.bind(null, slug, id)}><button name="acao" value="remover" className="btn-danger-link">Remover foto</button></form>}
          </div>)}
        </div>
      )}
      <Tabela titulo="Dados">
        {CAMPOS.filter(([c]) => tudo[c as string]).map(([c, r]) => <tr key={c as string}><th className={th}>{r as string}</th><td className={TD}>{texto(c as string, tudo[c as string])}</td></tr>)}
        </Tabela>
      <Conjuge slug={slug} id={id} dados={casal} editar={podeAgirNaFila(permissoes)} />
      <Tabela titulo="Histórico" colunas={["Quando", "O quê", "Detalhe"]}>
        {historico.map((h) => <tr key={h.id}><td className={`${TD} whitespace-nowrap text-xs`}>{h.em.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td>
          <td className={TD}>{h.tipo.replaceAll("_", " ")}</td><td className={TD}>{h.texto}{h.autor ? ` (${h.autor})` : ""}</td></tr>)}
      </Tabela>
    </div>
  );
}
