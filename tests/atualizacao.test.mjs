import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoEfetivo } from "../src/lib/atualizacao-estado.mjs";

test("atualização travada vira falha", () => {
  assert.equal(estadoEfetivo("rodando", 1000), "rodando");
  assert.equal(estadoEfetivo("rodando", 3_600_000), "falhou");
  assert.equal(estadoEfetivo("", 0), "parado");
});
