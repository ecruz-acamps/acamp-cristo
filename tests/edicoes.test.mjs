import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { incluir, retirar, definirTribo, encerrar, registrarQuemFez, desfazerQuemFez } from "../src/lib/edicoes.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "e" + Date.now().toString(36);
let A, B, ficha, edicao, triboB, conta;
const como = (fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${A}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const status = async () => (await dono`select status from app.pre_ficha where id = ${ficha}`)[0].status;

before(async () => {
  [{ id: A }] = await dono`insert into app.acampamento (slug, nome) values (${s + "a"}, 'a') returning id`;
  [{ id: B }] = await dono`insert into app.acampamento (slug, nome) values (${s + "b"}, 'b') returning id`;
  [{ id: conta }] = await dono`select app.conta_obter_ou_criar(${s + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${A}, ${conta}, 'x') returning id`;
  const [pf] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${A}, 'x', '{*}') returning id`;
  await dono`insert into app.pessoa_perfil values (${A}, ${p.id}, ${pf.id})`;
  [{ id: ficha }] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
    values (${A}, 'juvenil', 'Teste Edicao', '2000-01-01', '48999999999', 'X', 'SC', '{}', '[]') returning id`;
  [{ id: edicao }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${A}, 'juvenil', 1) returning id`;
  [{ id: triboB }] = await dono`select id from app.tribo where acampamento_id = ${B} limit 1`;
});
after(async () => { await dono.end(); await app.end(); });

test("incluir confirma e não duplica", async () => {
  assert.equal(await como((tx) => incluir(tx, A, edicao, ficha)), true);
  assert.equal(await status(), "confirmado");
  assert.equal(await como((tx) => incluir(tx, A, edicao, ficha)), false);
});
test("não usa tribo de outro acampamento", async () => {
  await assert.rejects(como((tx) => definirTribo(tx, edicao, ficha, triboB)), /foreign key/);
});
test("trava de separação vale na troca manual", async () => {
  const [{ id: outra }] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
    values (${A}, 'juvenil', 'Outra', '2000-01-01', '48988888888', 'X', 'SC', '{}', '[]') returning id`;
  await como((tx) => incluir(tx, A, edicao, outra));
  await dono`insert into app.separacao (acampamento_id, edicao_id, ficha_a, ficha_b) values (${A}, ${edicao}, ${ficha}, ${outra})`;
  const [t] = await dono`select id from app.tribo where acampamento_id = ${A} limit 1`;
  assert.equal(await como((tx) => definirTribo(tx, edicao, ficha, t.id)), true);
  await assert.rejects(como((tx) => definirTribo(tx, edicao, outra, t.id)), /TRAVA/);
});
test("encerrar marca participação e trava a edição", async () => {
  assert.equal(await como((tx) => encerrar(tx, A, edicao)), true);
  assert.equal(await status(), "participou");
  assert.equal(await como((tx) => retirar(tx, A, edicao, ficha)), false);
});
test("registrar quem fez um acampamento antigo, e desfazer", async () => {
  const [{ id: antiga }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero, encerrada_em) values (${A}, 'juvenil', 99, now()) returning id`;
  const [{ id: nova }] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
    values (${A}, 'juvenil', 'Antigo', '1990-01-01', '48977777777', 'X', 'SC', '{}', '[]') returning id`;
  const st = async () => (await dono`select status from app.pre_ficha where id = ${nova}`)[0].status;
  assert.equal(await como((tx) => registrarQuemFez(tx, A, antiga, nova, null)), true);
  assert.equal(await st(), "participou");
  assert.equal(await como((tx) => registrarQuemFez(tx, A, antiga, nova, null)), false);
  assert.equal(await como((tx) => desfazerQuemFez(tx, A, antiga, nova)), true);
  assert.equal(await st(), "confirmado");
});
test("apagar preenchimento: só cartão enviado ou devolvido volta em branco", async () => {
  const [{ id: n }] = await dono`insert into app.nucleo (acampamento_id, nome) values (${A}, 'Centro') returning id`;
  const [{ id: e }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${A}, 'juvenil', 100) returning id`;
  const [{ id: c }] = await dono`insert into app.ficha_online (acampamento_id, edicao_id, numero, nucleo_id, contra_senha, status, dados)
    values (${A}, ${e}, 1, ${n}, 'abc', 'ENVIADA', '{}') returning id`;
  const limpar = async () => (await como((tx) => tx`select app.ficha_limpar(${c}) as ok`))[0].ok;
  assert.equal(await limpar(), true);
  assert.equal((await dono`select status from app.ficha_online where id = ${c}`)[0].status, "DISPONIVEL");
  assert.equal(await limpar(), false);
});
