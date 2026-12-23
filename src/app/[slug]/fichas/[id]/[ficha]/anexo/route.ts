import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";

const MAXIMO = 8 * 1024 * 1024;
const uuid = /^[0-9a-f-]{36}$/;
type Ctx = { params: Promise<{ slug: string; id: string; ficha: string }> };

// o tipo sai do conteúdo do arquivo, não do nome que veio do navegador
function tipoDe(b: Buffer) {
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  return null;
}

async function entrar(ctx: Ctx) {
  const { slug, id, ficha } = await ctx.params;
  const acesso = await exigirAcesso(slug, "prefichas.editar");
  return { slug, id, ficha, ...acesso, ok: uuid.test(id) && /^\d{1,18}$/.test(ficha) };
}

export async function GET(req: Request, ctx: Ctx) {
  const { id, ficha, contaId, acampamento, ok } = await entrar(ctx);
  const anexo = new URL(req.url).searchParams.get("a") ?? "";
  if (!ok || !uuid.test(anexo)) return new Response(null, { status: 404 });
  const [r] = await noContexto(contaId, acampamento.id, async (tx) => {
    const linhas = await tx`select nome, tipo, dados from app.ficha_anexo where id = ${anexo} and edicao_id = ${id} and pre_ficha_id = ${ficha}`;
    if (linhas.length) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'ficha.anexo.ver', ${tx.json({ edicao: id, ficha })})`;
    return linhas;
  });
  if (!r) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(r.dados as Buffer), { headers: { "content-type": r.tipo, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(r.nome)}`,
    "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}

export async function POST(req: Request, ctx: Ctx) {
  // só aceita envio feito pelas próprias telas do sistema
  const origem = req.headers.get("origin");
  if (!origem || new URL(origem).host !== req.headers.get("host")) return new Response(null, { status: 403 });
  const { slug, id, ficha, contaId, acampamento, ok } = await entrar(ctx);
  if (!ok) return new Response(null, { status: 404 });
  const volta = (q: string) => new Response(null, { status: 303, headers: { location: `/${slug}/fichas/${id}/${ficha}?${q}` } });
  if (Number(req.headers.get("content-length") ?? 0) > MAXIMO + 100_000) return volta("anexo=grande");
  const form = await req.formData();
  const remover = String(form.get("remover") ?? "");
  const arquivo = form.get("arquivo");
  const especie = form.get("especie") === "comprovante" ? "comprovante" : "ficha";
  let dados: Buffer | null = null, tipo: string | null = null;
  if (!remover) {
    if (!(arquivo instanceof File) || !arquivo.size) return volta("anexo=tipo");
    if (arquivo.size > MAXIMO) return volta("anexo=grande");
    dados = Buffer.from(await arquivo.arrayBuffer());
    tipo = tipoDe(dados);
    if (!tipo) return volta("anexo=tipo");
  }
  let feito = false;
  try {
    feito = await noContexto(contaId, acampamento.id, async (tx) => {
      const n = remover
        ? (uuid.test(remover) ? (await tx`delete from app.ficha_anexo where id = ${remover} and edicao_id = ${id} and pre_ficha_id = ${ficha}`).count : 0)
        : (await tx`insert into app.ficha_anexo (acampamento_id, edicao_id, pre_ficha_id, nome, tipo, dados, especie)
            select ${acampamento.id}, p.edicao_id, p.pre_ficha_id, ${(arquivo as File).name.slice(-120)}, ${tipo}, ${dados}, ${especie}
            from app.participacao p join app.edicao e on e.id = p.edicao_id where p.edicao_id = ${id} and p.pre_ficha_id = ${ficha} and e.encerrada_em is null`).count;
      if (n) await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
        values (${acampamento.id}, ${contaId}, ${remover ? "ficha.anexo.remover" : "ficha.anexo.enviar"}, ${tx.json({ edicao: id, ficha })})`;
      return n > 0;
    });
  } catch { feito = false; }
  return volta(feito ? "anexo=ok" : "anexo=falha");
}
