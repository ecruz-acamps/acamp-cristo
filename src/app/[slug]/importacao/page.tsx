import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { Aviso, Tabela, TD, Titulo } from "../../ui";
import { aplicar, desfazer, enviar } from "./acoes";

const TIPO: Record<string, string> = { fora: "Não entra", ignorada: "Já existe", conferir: "Entra, conferir" };

export default async function Importacao({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, "*");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    lotes: await tx`select id::text, arquivo, criada_em, aplicada_em, resumo from app.importacao order by criada_em desc limit 30`,
    lote: /^[0-9a-f-]{36}$/.test(sp.lote ?? "") ? (await tx`select id::text, arquivo, aplicada_em, resumo, pendencias from app.importacao where id = ${sp.lote!}`)[0] : null,
  }));
  const l = d.lote, r = l?.resumo;
  const quando = (x: Date) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(x);

  return (
    <div data-tela className="max-w-4xl">
      <Titulo texto="Importar pré-fichas" sub="Planilha CSV ou Excel. A data da pré-ficha da planilha é a data de entrada na fila. Primeiro o sistema confere e mostra o resultado; nada é gravado antes de você confirmar.">
        <Link href={`/${slug}/prefichas`} className="qd-btn qd-btn-ghost text-sm">Voltar para a fila</Link>
        <a href={`/${slug}/importacao/modelo`} className="qd-btn qd-btn-ghost text-sm">Baixar modelo</a>
      </Titulo>
      {sp.erro && <Aviso erro>{sp.erro}</Aviso>}
      {sp.ok && <Aviso>{sp.ok} ficha(s) importada(s).</Aviso>}
      {sp.desfeito && <Aviso>Importação desfeita.</Aviso>}
      {sp.usadas && <Aviso erro>{sp.usadas} ficha(s) deste lote já foram usadas no sistema. Para apagar mesmo assim, marque a caixa antes de desfazer.</Aviso>}

      <form action={enviar.bind(null, slug)} className="card p-4 mb-6 flex flex-wrap items-center gap-3 text-sm">
        <input type="file" name="arquivo" required accept=".csv,.xlsx" aria-label="Planilha" />
        <button className="btn-primary px-4 py-2">Conferir planilha</button>
        <span className="w-full opacity-70">Colunas obrigatórias: Nome, Data de nascimento, Sexo, Estado civil, Telefone, Cidade e Estado. Para entrar na fila, também Data da Pré-Ficha e Aguardando Acampamento.</span>
      </form>

      {l && r && (
        <section className="mb-8">
          <h2 className="font-semibold mb-2">{l.arquivo as string}: {l.aplicada_em ? "importada" : "conferência"}</h2>
          <p className="text-sm mb-3">
            {r.linhas} linha(s): <strong>{l.aplicada_em ? r.gravadas : r.importar}</strong> {l.aplicada_em ? "importadas" : "para importar"} ({r.naFila} na fila, {r.jaParticiparam} que já participaram),
            {" "}{r.ignoradas} já existiam, {r.fora} ficam de fora e {r.comAlerta} pedem conferência.{r.edicoesNovas > 0 && ` ${r.edicoesNovas} edição(ões) antiga(s) serão criadas já encerradas.`}
          </p>
          {!l.aplicada_em && r.importar > 0 && (
            <form action={aplicar.bind(null, slug)} className="mb-4"><input type="hidden" name="lote" value={l.id as string} />
              <button className="btn-primary px-4 py-2 text-sm">Importar {r.importar} ficha(s)</button></form>
          )}
          {(l.pendencias as any[]).length > 0 && (
            <Tabela titulo="Linhas para olhar" colunas={["Linha", "Nome", "Resultado", "Motivo"]}>
              {(l.pendencias as any[]).slice(0, 500).map((p, i) => (
                <tr key={i}><td className={TD}>{p.linha}</td><td className={TD}>{p.nome}</td><td className={`${TD} whitespace-nowrap`}>{TIPO[p.tipo]}</td><td className={`${TD} text-xs`}>{p.motivo}</td></tr>
              ))}
            </Tabela>
          )}
        </section>
      )}

      <Tabela titulo="Importações" colunas={["Quando", "Arquivo", "Fichas", ""]}>
        {d.lotes.map((x) => (
          <tr key={x.id as string}>
            <td className={`${TD} whitespace-nowrap`}>{quando(x.criada_em as Date)}</td>
            <td className={TD}><Link href={`?lote=${x.id}`} className="btn-link">{x.arquivo as string}</Link></td>
            <td className={TD}>{x.aplicada_em ? (x.resumo as any).gravadas : "não importada"}</td>
            <td className={TD}>
              <form action={desfazer.bind(null, slug)} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="lote" value={x.id as string} />
                {sp.usadas && sp.lote === x.id && <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="forcar" /> apagar mesmo assim</label>}
                <button className="btn-danger-link">{x.aplicada_em ? "Desfazer" : "Descartar"}</button>
              </form>
            </td>
          </tr>
        ))}
        {!d.lotes.length && <tr><td colSpan={4} className={`${TD} opacity-60`}>Nenhuma importação.</td></tr>}
      </Tabela>
    </div>
  );
}
