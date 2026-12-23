import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { gerarPdfFicha, quebrarLinhas, textoPdf } from "../src/lib/pdf-ficha.mjs";

test("texto do PDF: acentos ficam, emoji vira ?, linha longa quebra", () => {
  assert.equal(textoPdf("São João 🙏"), "São João ?");
  assert.deepEqual(quebrarLinhas("abcdefghij kl", 4, (s) => s.length), ["abcd", "efgh", "ij", "kl"]);
});

test("PDF sai mesmo com texto enorme, imagem ruim e campos vazios", async () => {
  const pdf = await gerarPdfFicha({ acampamento: "A", edicao: "1º FAC", numero: 7, nucleo: null, termos: ["Termo ".repeat(100)],
    selfie: Buffer.from("x"), logo: null, enviadaEm: new Date(), aprovadaEm: null, aprovadaPor: null,
    dados: { nome: "Maria 🙂 Silva", motivo: "porque ".repeat(1500), responsaveis: [], cpf: "52998224725" } });
  const doc = await PDFDocument.load(pdf);
  assert.ok(doc.getPageCount() > 1);
  assert.equal(doc.getTitle(), "Ficha 007 - Maria ? Silva");
});
