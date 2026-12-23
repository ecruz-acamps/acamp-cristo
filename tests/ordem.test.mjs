import { test } from "node:test";
import assert from "node:assert/strict";
import { compararServos, moverNaOrdem } from "../src/lib/ordem.mjs";

const s = (id, nome, funcao = "INTEGRANTE", extra = {}) => ({ id, nome, funcao, status: "ATIVO", confirmado: false, ordem: null, ...extra });

test("ordem do setor: função, depois quem disse sim, depois as setas", () => {
  const l = [s("c", "Carla"), s("a", "Ana"), s("z", "Zeca", "COORDENADOR"), s("b", "Bia", "INTEGRANTE", { confirmado: true })];
  assert.deepEqual([...l].sort(compararServos).map((x) => x.id), ["z", "b", "a", "c"]);
  assert.deepEqual(moverNaOrdem(l, "c", "subir"), [{ id: "z", ordem: 1 }, { id: "b", ordem: 2 }, { id: "c", ordem: 3 }, { id: "a", ordem: 4 }]);
  assert.equal(moverNaOrdem(l, "a", "subir"), null);
});
