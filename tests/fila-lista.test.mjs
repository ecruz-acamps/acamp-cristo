import { test } from "node:test";
import assert from "node:assert/strict";
import { celula, filtrarFila, repetidas } from "../src/lib/fila-lista.mjs";

const linhas = [
  { id: "1", nome: "Érica", cidade: "São José", bairro: "Centro", status: "aguardando", modalidade: "fac", telefone: "(48) 99999-1111", email: "a@x.com" },
  { id: "2", nome: "Ana", cidade: "Palhoça", bairro: null, status: "desistiu", modalidade: "fac", telefone: "48999991111", email: null },
];

test("fila: padrão mostra só quem está na fila e busca ignora acento", () => {
  assert.deepEqual(filtrarFila(linhas, {}).map((l) => l.id), ["1"]);
  assert.deepEqual(filtrarFila(linhas, { status: "todos", q: "erica" }).map((l) => l.id), ["1"]);
  assert.deepEqual(filtrarFila(linhas, { status: "todos", ordem: "nome" }).map((l) => l.id), ["2", "1"]);
  assert.deepEqual([...repetidas(linhas)].sort(), ["1", "2"]);
});

test("CSV: fórmula vira texto", () => {
  assert.equal(celula("=1+1"), '"\'=1+1"');
  assert.equal(celula('a"b'), '"a""b"');
});
