import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { planilha } from "../src/lib/planilha.mjs";

test("planilha: abas sem nome repetido e texto nunca vira fórmula", async () => {
  const f = { nome: "A/B", titulo: "T & <x>", colunas: [["Nome", 30], ["Nº", 8]], linhas: [["=1+1", 7]] };
  const zip = await JSZip.loadAsync(await planilha([f, f]));
  const livro = await zip.file("xl/workbook.xml").async("string");
  assert.match(livro, /name="A-B"/);
  assert.match(livro, /name="A-B \(2\)"/);
  const folha = await zip.file("xl/worksheets/sheet1.xml").async("string");
  assert.ok(!folha.includes("<f>"));
  assert.match(folha, /T &amp; &lt;x&gt;/);
  assert.match(folha, /<v>7<\/v>/);
});
