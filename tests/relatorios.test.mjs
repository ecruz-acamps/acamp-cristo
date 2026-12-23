import { test } from "node:test";
import assert from "node:assert/strict";
import { camisetas, cidades, coordenacao } from "../src/lib/relatorios.mjs";

test("camisetas na ordem, com sem tamanho no fim", () => {
  assert.deepEqual(camisetas([null, "GG", "P", "P", "infantil"]), [["P", 2], ["GG", 1], ["infantil", 1], ["sem tamanho", 1]]);
});
test("cidades agrupam grafias", () => {
  assert.deepEqual(cidades(["Florianópolis", "florianopolis "], ["FLORIANÓPOLIS", null])[0], { nome: "Florianópolis", campistas: 2, servos: 1 });
});
test("coordenação ordena por quantidade", () => {
  const l = (id, nome) => ({ pessoa_id: id, nome, funcao: "APOIO", setor: "X", edicao: "1º" });
  assert.deepEqual(coordenacao([l("a", "A"), l("b", "B"), l("b", "B")]).map((x) => x.id), ["b", "a"]);
});
