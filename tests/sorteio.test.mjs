import { test } from "node:test";
import assert from "node:assert/strict";
import { sortear } from "../src/lib/sorteio.mjs";

const lcg = (s) => () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const gente = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), sexo: i % 2 ? "feminino" : "masculino", idade: 18 + (i % 10), tribo: null }));
const tribos = ["a", "b", "c", "d", "e", "f", "g"];

test("equilibra quantidade e sexo e respeita as travas", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const pessoas = gente(56);
    const { alocacoes, pendentes } = sortear({ pessoas, tribos, separados: [["0", "2"], ["0", "4"]], vetadas: { 1: ["a", "b"] } }, lcg(seed));
    assert.deepEqual(pendentes, []);
    assert.notEqual(alocacoes[0], alocacoes[2]);
    assert.notEqual(alocacoes[0], alocacoes[4]);
    assert.ok(!["a", "b"].includes(alocacoes[1]));
    for (const t of tribos) {
      const m = pessoas.filter((p) => alocacoes[p.id] === t);
      assert.equal(m.length, 8, `seed ${seed}`);
      assert.ok(Math.abs(m.filter((p) => p.sexo === "feminino").length - 4) <= 1, `seed ${seed}`);
    }
  }
});
test("sem lugar permitido, fica pendente", () => {
  assert.deepEqual(sortear({ pessoas: gente(1), tribos: ["a"], vetadas: { 0: ["a"] } }).pendentes, ["0"]);
});
