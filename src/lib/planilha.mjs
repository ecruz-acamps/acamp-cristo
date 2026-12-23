// Gera .xlsx simples (título, cabeçalho colorido, linhas) sem depender de biblioteca de planilha.
// Todo texto vai como texto ("inlineStr"), então nada digitado pelo usuário vira fórmula.
import JSZip from "jszip";

const xml = (v) => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const letra = (i) => (i < 26 ? "" : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));
const claro = (hex) => { const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b > 153; };
const NS = "http://schemas.openxmlformats.org", CT = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export function nomeFolha(base, usados) {
  const limpo = String(base).replace(/[:\\/?*[\]"<>|]/g, "-").trim().slice(0, 31) || "Planilha";
  let nome = limpo;
  for (let i = 2; usados.has(nome.toUpperCase()); i++) nome = `${limpo.slice(0, 26)} (${i})`;
  usados.add(nome.toUpperCase());
  return nome;
}

/** folhas: [{ nome, titulo, colunas: [[rotulo, largura]], linhas: [[...]], cor: "#1F3A6E" }] */
export async function planilha(folhas) {
  const usados = new Set(), zip = new JSZip();
  const lista = folhas.map((f) => ({ ...f, nome: nomeFolha(f.nome, usados), cor: (f.cor ?? "#1F3A6E").replace("#", "").toUpperCase() }));
  const cores = [...new Set(lista.map((f) => f.cor))];
  const celula = (v, ref, estilo) => typeof v === "number" && Number.isFinite(v)
    ? `<c r="${ref}" s="${estilo}"><v>${v}</v></c>`
    : `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${xml(v ?? "")}</t></is></c>`;
  lista.forEach((f, n) => {
    const estilo = 2 + cores.indexOf(f.cor), fim = letra(f.colunas.length - 1);
    const linha = (vals, r, s) => `<row r="${r}">${vals.map((v, i) => celula(v, letra(i) + r, s)).join("")}</row>`;
    zip.file(`xl/worksheets/sheet${n + 1}.xml`, `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${NS}/spreadsheetml/2006/main">`
      + `<sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" state="frozen"/></sheetView></sheetViews>`
      + `<cols>${f.colunas.map(([, w], i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      + `<sheetData>${linha([f.titulo], 1, 1)}${linha(f.colunas.map(([t]) => t), 2, estilo)}${f.linhas.map((l, i) => linha(l, i + 3, 0)).join("")}</sheetData>`
      + `<autoFilter ref="A2:${fim}${f.linhas.length + 2}"/>${f.colunas.length > 1 ? `<mergeCells count="1"><mergeCell ref="A1:${fim}1"/></mergeCells>` : ""}</worksheet>`);
  });
  zip.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="${NS}/spreadsheetml/2006/main">`
    + `<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font>`
    + `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF1F2A37"/><name val="Calibri"/></font></fonts>`
    + `<fills count="${2 + cores.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>`
    + `${cores.map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`).join("")}</fills>`
    + `<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>`
    + `<cellXfs count="${2 + cores.length}"><xf/><xf fontId="1" applyFont="1"/>${cores.map((c, i) => `<xf fontId="${claro(c) ? 3 : 2}" fillId="${2 + i}" applyFont="1" applyFill="1"/>`).join("")}</cellXfs></styleSheet>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>`
    + `${lista.map((f, i) => `<sheet name="${xml(f.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${NS}/package/2006/relationships">`
    + `${lista.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}`
    + `<Relationship Id="rId${lista.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>`
    + `${lista.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join("")}</Types>`);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export function baixar(bytes, nome) {
  const arquivo = nome.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-zA-Z0-9.]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return new Response(bytes, { headers: { "content-type": `${CT}.sheet`, "content-disposition": `attachment; filename="${arquivo}"`, "cache-control": "private, no-store" } });
}
