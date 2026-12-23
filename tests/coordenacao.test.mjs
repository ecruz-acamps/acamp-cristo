import { test } from "node:test";
import assert from "node:assert/strict";
import { montar, SETOR_MISSAO } from "../src/lib/coordenacao.mjs";

test("relatório de coordenação separa missão de setores e filtra por nome sem acento", () => {
  const p = (pessoaId, nome, setor, funcao) => ({ pessoaId, nome, setor, funcao, missao: "1º Juvenil", tipo: "juvenil" });
  const r = montar([p("1", "José", SETOR_MISSAO, "COORDENADOR"), p("1", "José", "COZINHA", "APOIO"), p("2", "Ana", "COZINHA", "INTEGRANTE")], { q: "jose" });
  assert.equal(r.missao[0].total, 1);
  assert.equal(r.setores.length, 1);
  assert.equal(r.setores[0].porFuncao.APOIO, 1);
});
