import { test } from "node:test";
import assert from "node:assert/strict";
import { cruzar, filtrar } from "../src/lib/cruzamento.mjs";

test("cruzamento: nome sem acento, quem nunca serviu e aviso de telefone", () => {
  const campistas = [{ id: 1, nome: "José da Silva", celular: "48999990001" }, { id: 2, nome: "Ana Souza", celular: "(48) 99999-0002" }];
  const reg = (nome, missaoId, encerrada, celular = null) => ({ nome, missaoId, encerrada, celular, status: "ATIVO" });
  const linhas = cruzar(campistas, [reg("JOSE DA SILVA", "a", true), reg("Pedro Souza", "b", false, "48999990002")], "b");
  assert.equal(linhas[0].nuncaServiu, false);
  assert.equal(linhas[1].avisoTelefone, "Pedro Souza");
  assert.deepEqual(filtrar(linhas, "nunca").map((l) => l.campista.id), [2]);
});
