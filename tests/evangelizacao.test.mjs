import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveVizinha, formarEquipes, normalizarCidade, sortearCasas, calcularCotas } from "../src/lib/evangelizacao.mjs";

const viz = new Set([chaveVizinha(0, 1)]);
test("cidade normalizada", () => assert.equal(normalizarCidade(" São José - SC "), "sao jose"));
test("equipes de três, cada servo uma vez", () => {
  const s = Array.from({ length: 7 }, (_, i) => ({ id: i, cidadeId: i % 2, temCarro: i < 2 }));
  const { equipes } = formarEquipes(s, viz);
  assert.deepEqual(equipes.map((e) => e.length).sort(), [3, 4]);
  assert.equal(new Set(equipes.flat()).size, 7);
});
test("casa nunca vai para equipe com servo da mesma cidade", () => {
  const eq = [{ id: 0, cidades: [0, 0, 0], carros: 1 }, { id: 1, cidades: [1, 1, 1], carros: 1 }];
  const casas = [0, 1, 0, 1, null].map((cidadeId, id) => ({ id, cidadeId, bairro: "c", fixadaEm: null }));
  const r = sortearCasas(eq, casas, viz);
  for (const [casa, e] of r.alocacao) assert.notEqual(casas[casa].cidadeId, eq[e].cidades[0]);
  assert.equal(r.alocacao.size, 4);
  assert.deepEqual(r.pendencias, [{ casaId: 4, motivo: "SEM_CIDADE" }]);
});
test("cotas na proporção dos carros", () => assert.deepEqual(calcularCotas([1, 2], 9), [3, 6]));
