import { test } from "node:test";
import assert from "node:assert/strict";
import { lerEstado, lerResultado, montarPedido } from "../src/lib/ha.mjs";

const chave = `ssh-ed25519 ${"A".repeat(68)} acamp-ha@servidor2`;
const bom = { outro_ip: "10.0.0.2", este_nome: "Servidor 1", outro_nome: "Servidor 2", chave_outro: chave };

test("pedido de configuração vira linhas chave=valor", () => {
  const { texto } = montarPedido("configurar", bom);
  assert.equal(texto, `acao=configurar\noutro_ip=10.0.0.2\neste_nome=Servidor 1\noutro_nome=Servidor 2\nchave_outro=${chave}\n`);
  assert.equal(montarPedido("alternar").texto, "acao=alternar\n");
});

test("recusa o que poderia injetar outra linha ou código", () => {
  for (const [campo, valor] of [["este_nome", "a\nacao=desativar"], ["este_nome", "$(reboot)"], ["outro_nome", 'a"b'],
    ["outro_ip", "10.0.0.999"], ["outro_ip", "host.local"], ["chave_outro", "ssh-rsa AAAA"], ["outro_nome", "Servidor 1"]])
    assert.ok(montarPedido("configurar", { ...bom, [campo]: valor }).erro, `${campo}=${valor}`);
  assert.ok(montarPedido("rm -rf /").erro);
});

test("leitura do que o servidor responde", () => {
  assert.deepEqual(lerResultado("erro\nA réplica não está em dia.\n"), { ok: false, mensagem: "A réplica não está em dia." });
  assert.equal(lerResultado(""), null);
  assert.equal(lerEstado("{quebrado"), null);
  assert.equal(lerEstado('{"papel":"ativo"}').papel, "ativo");
});
