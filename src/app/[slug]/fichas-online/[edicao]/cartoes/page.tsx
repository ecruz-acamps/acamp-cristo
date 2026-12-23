import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { formatarSenha } from "@/lib/ficha-online.mjs";
import { CopiarCartao } from "../../copiar";
import { mensagemCartao } from "@/lib/cartao.mjs";
import { Imprimir } from "../../imprimir";

export default async function Cartoes({ params }: { params: Promise<{ slug: string; edicao: string }> }) {
  const { slug, edicao } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.editar", "prefichas.nucleo"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [e] = await tx`select e.numero, e.ficha_codigo, m.rotulo from app.edicao e join app.modalidade m on m.valor = e.modalidade where e.id = ${edicao}`;
    return e ? { e, modelo: (await tx`select mensagem_cartao from app.acampamento`)[0]?.mensagem_cartao as string | null, fichas: await tx`select f.numero, f.contra_senha, n.nome as nucleo from app.ficha_online f join app.nucleo n on n.id = f.nucleo_id
      where f.edicao_id = ${edicao} and f.status = 'DISPONIVEL' order by n.nome, f.numero` } : null;
  });
  if (!d?.e.ficha_codigo) return (<div data-tela><Link href={`/${slug}/fichas-online/${edicao}`} className="btn-link text-sm">← Voltar</Link><p className="mt-2">Abra a ficha online uma vez para gerar o endereço dos cartões.</p></div>);
  const h = await headers();
  const link = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/${slug}/ficha/${d.e.ficha_codigo}`;
  return (
    <div data-tela>
      <div className="naoimprime flex items-center gap-3 mb-4"><Link href={`/${slug}/fichas-online/${edicao}`} className="btn-link text-sm">← Voltar</Link><Imprimir classe="qd-btn-ghost text-sm" /></div>
      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">{d.fichas.map((f) => (
        <div className="border-2 border-dashed border-gray-400 rounded-lg p-3 bg-white break-inside-avoid [overflow-wrap:anywhere]" key={f.numero}>
          <div className="text-xs text-[var(--ink-soft)]">{acampamento.nome} · {d.e.numero}º {d.e.rotulo}</div>
          <p className="my-2">Nº <strong>{f.numero}</strong> · Contra-senha <strong>{formatarSenha(f.contra_senha)}</strong></p>
          <div className="text-xs text-[var(--ink-soft)]">Preencha em: {link}<br />Núcleo: {f.nucleo}</div>
          <div className="mt-2"><CopiarCartao texto={mensagemCartao(d.modelo, { acampamento: acampamento.nome, missao: `${d.e.numero}º ${d.e.rotulo}`, numero: f.numero, contra_senha: formatarSenha(f.contra_senha), link })} /></div>
        </div>))}</div>
      {!d.fichas.length && <p>Nenhum cartão sem preencher.</p>}
    </div>
  );
}
