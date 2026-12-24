import { test } from "node:test";
import assert from "node:assert/strict";
import { sortear, nucleosPequenos } from "../src/lib/sorteio.mjs";

const p = (id, sexo, nucleo) => ({ id, sexo, idade: 20, nucleo, tribo: null });

test("núcleo pequeno vai para tribos diferentes", () => {
  const pessoas = [p("1", "f", "a"), p("2", "f", "a"), p("3", "f", "a"), p("4", "f", "a"),
    ...Array.from({ length: 12 }, (_, i) => p(String(10 + i), i % 2 ? "m" : "f", "grande"))];
  assert.deepEqual([...nucleosPequenos(pessoas).keys()], ["a"]);
  for (let vez = 0; vez < 30; vez++) {
    const { alocacoes } = sortear({ pessoas, tribos: ["t1", "t2", "t3", "t4"] });
    assert.equal(new Set(["1", "2", "3", "4"].map((id) => alocacoes[id])).size, 4);
  }
});
