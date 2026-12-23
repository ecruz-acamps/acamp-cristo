// Precisa de banco DESCARTÁVEL já migrado: DATABASE_ADMIN_URL e DATABASE_URL.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { podeConceder } from "../src/lib/permissoes.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const sufixo = Date.now().toString(36);
let A, B, conta;

async function criar(nome) {
  const [a] = await dono`insert into app.acampamento (slug, nome) values (${nome + sufixo}, ${nome}) returning id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, nome) values (${a.id}, ${"Pessoa " + nome}) returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome) values (${a.id}, 'x') returning id`;
  return { id: a.id, pessoa: p.id, perfil: f.id };
}
const como = (tenant, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${tenant}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});

before(async () => {
  A = await criar("a"); B = await criar("b");
  [{ id: conta }] = await dono`select app.conta_obter_ou_criar(${sufixo + "@teste.local"}, 'h1') as id`;
  const [eu] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${A.id}, ${conta}, 'Pessoa a') returning id`;
  const [adm] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${A.id}, 'adm', '{*}') returning id`;
  await dono`insert into app.pessoa_perfil values (${A.id}, ${eu.id}, ${adm.id})`;
});
after(async () => { await dono.end(); await app.end(); });

test("sem contexto não se vê nada", async () => {
  assert.equal((await app`select * from app.pessoa`).length, 0);
});
test("um acampamento não vê o outro", async () => {
  const r = await como(A.id, (tx) => tx`select nome from app.pessoa`);
  assert.deepEqual(r.map((x) => x.nome), ["Pessoa a", "Pessoa a"]);
});
test("não altera nem apaga dado de outro", async () => {
  assert.equal((await como(A.id, (tx) => tx`update app.pessoa set nome = 'x' where id = ${B.pessoa}`)).count, 0);
  assert.equal((await como(A.id, (tx) => tx`delete from app.pessoa where id = ${B.pessoa}`)).count, 0);
});
test("não grava no tenant alheio", async () => {
  await assert.rejects(como(A.id, (tx) => tx`insert into app.pessoa (acampamento_id, nome) values (${B.id}, 'x')`), /row-level security/);
});
test("não mistura pessoa e perfil de acampamentos diferentes", async () => {
  await assert.rejects(como(A.id, (tx) => tx`insert into app.pessoa_perfil values (${A.id}, ${A.pessoa}, ${B.perfil})`), /foreign key/);
});
test("aplicação não lê contas nem sessões", async () => {
  await assert.rejects(app`select * from app.conta`, /permission denied/);
  await assert.rejects(app`select * from app.sessao`, /permission denied/);
});
test("auditoria não se apaga", async () => {
  await assert.rejects(como(A.id, (tx) => tx`delete from app.auditoria`), /permission denied/);
});
test("conta existente mantém a senha", async () => {
  await como(A.id, (tx) => tx`select app.conta_obter_ou_criar(${sufixo + "@teste.local"}, 'h2')`);
  const [c] = await dono`select senha_hash from app.conta where id = ${conta}`;
  assert.equal(c.senha_hash, "h1");
});
test("não concede o que não tem", () => {
  assert.equal(podeConceder(["usuarios.gerenciar"], ["*"]), false);
  assert.equal(podeConceder(["*"], ["quadrante.ver"]), true);
});
