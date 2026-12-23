import { Readable } from "node:stream";
import JSZip from "jszip";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

// Zip das fichas preenchidas, uma pasta por tribo. Cada arquivo só é lido do banco quando chega a sua vez.
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; edicao: string }> }) {
  const { slug, edicao } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["quadrante.ver", "quadrante.editar"]);
  if (!/^[0-9a-f-]{36}$/.test(edicao)) return new Response(null, { status: 404 });
  const lista = await noContexto(contaId, acampamento.id, async (tx) => {
    const l = await tx`select id, nome, numero, tribo from app.evang_anexos(${edicao})`;
    if (l.length) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'evangelizacao.baixar-fichas', ${tx.json({ edicao, arquivos: l.length })})`;
    return l;
  });
  if (!lista.length) return new Response("Nada para baixar: a secretaria ainda não liberou ou não há fichas anexadas.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const limpo = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").slice(0, 100);
  const zip = new JSZip(), usados = new Set<string>();
  for (const a of lista) {
    const pasta = limpo(a.tribo ?? "SEM TRIBO");
    let caminho = `${pasta}/${a.numero ?? "s-n"} - ${limpo(a.nome)}`;
    for (let i = 2; usados.has(caminho.toLowerCase()); i++) caminho = `${pasta}/${a.numero ?? "s-n"} - ${i} - ${limpo(a.nome)}`;
    usados.add(caminho.toLowerCase());
    let lido = false;
    zip.file(caminho, new Readable({ read() {
      if (lido) return;
      lido = true;
      noContexto(contaId, acampamento.id, (tx) => tx`select app.evang_anexo(${edicao}, ${a.id}) as dados`)
        .then(([r]) => { if (r.dados) this.push(r.dados); this.push(null); }, (e) => this.destroy(e));
    } }));
  }
  const saida = zip.generateNodeStream({ streamFiles: true, compression: "STORE" });
  return new Response(Readable.toWeb(new Readable().wrap(saida)) as ReadableStream, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="fichas-por-tribo.zip"`, "cache-control": "no-store" },
  });
}
