import { test, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { consultar, escolher, mascarar, vocabulario } from "../src/lib/piozinho.mjs";

const nomes = new Set(["joao", "silva", "maria", "souza", "rosa"]);

test("nomes, e-mails e documentos não saem na pergunta", () => {
  const r = mascarar("Qual a situação do joão da silva e da Maria Souza? CPF 123.456.789-00, x@y.com", nomes);
  assert.equal(r.texto, "Qual a situação do NOME1 e da NOME2? CPF (número), (e-mail)");
  assert.deepEqual(r.mapa, { NOME1: "joão da silva", NOME2: "Maria Souza" });
  assert.equal(mascarar("cadê a Maria Rosa?", nomes).texto, "cadê a NOME1?");
  assert.equal(mascarar("onde está o Ezequiel?", nomes).texto, "onde está o NOME1?"); // não cadastrado, mas com maiúscula
  assert.equal(mascarar("Quantos na tribo Rosa do 12º Sênior?", nomes, ["Sênior", "Rosa"]).texto, "Quantos na tribo Rosa do 12º Sênior?");
});

test("ao Gemini vão só a pergunta e as consultas; volta a escolha", async () => {
  let corpo, chave;
  const r = await escolher("fila do NOME1", { GEMINI_API_KEY: "k" }, async (_, o) => {
    corpo = JSON.parse(o.body); chave = o.headers["x-goog-api-key"];
    return { ok: true, json: async () => ({ steps: [{ type: "function_call", name: "pessoa", arguments: { nome: "NOME1" } }] }) };
  });
  assert.deepEqual(r, { nome: "pessoa", args: { nome: "NOME1" } });
  assert.deepEqual(Object.keys(corpo).sort(), ["generation_config", "input", "model", "store", "tools"]);
  assert.equal(corpo.store, false);
  assert.equal(chave, "k");
  await assert.rejects(escolher("x", {}, async () => ({ ok: false, status: 429, text: async () => "" })), (e) => e.status === 429);
});

const dono = postgres(process.env.DATABASE_ADMIN_URL), app = postgres(process.env.DATABASE_URL);
after(async () => { await dono.end(); await app.end(); });

test("consultas rodam no contexto do usuário e respeitam a permissão", async () => {
  const [{ conta, camp }] = await dono`select p.conta_id as conta, p.acampamento_id as camp from app.pessoa p join app.conta c on c.id = p.conta_id
    join app.acampamento a on a.id = p.acampamento_id where c.email = 'admin@teste.local' and a.slug = 'demo'`;
  const como = (fn) => app.begin(async (tx) => {
    await tx`select set_config('app.conta_id', ${conta}, true), set_config('app.acampamento_id', ${camp}, true)`;
    return fn(tx);
  });
  const v = await como((tx) => vocabulario(tx));
  assert.ok(v.nomes.size > 0);
  for (const [nome, args] of [["fila", {}], ["pessoa", { nome: "teste" }], ["edicoes", {}], ["tribos", { numero: 1 }], ["nunca_serviram", {}], ["nao_sei", {}], ["apagar_tudo", {}]]) {
    const r = await como((tx) => consultar(tx, ["*"], nome, args));
    assert.ok(r.titulo && r.linhas.length, nome);
  }
  assert.equal((await como((tx) => consultar(tx, ["assistente.usar"], "fila", {}))).titulo, "Sem acesso");
  assert.equal((await como((tx) => consultar(tx, ["prefichas.ver"], "nunca_serviram", {}))).titulo, "Sem acesso");
  assert.equal((await como((tx) => consultar(tx, ["*"], "fila", { modalidade: "inexistente" }))).titulo, "Modalidade não encontrada");
});
