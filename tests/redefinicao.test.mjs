import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { novoToken, resumo } from "../src/lib/redefinicao.mjs";

const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const email = `redef-${process.pid}@teste.local`;
let conta;
before(async () => {
  [{ id: conta }] = await admin`insert into app.conta (email, senha_hash, trocar_senha) values (${email}, 'velha', true) returning id`;
});
after(async () => {
  await admin`delete from app.conta where id = ${conta}`;
  await admin`delete from app.envio_publico where chave like ${"%" + email}`.catch(() => {});
  await admin.end(); await app.end();
});

const pedir = async (e, t) => (await app`select app.redefinicao_pedir(${e}, ${resumo(t)}) as ok`)[0].ok;
const usar = async (t, s) => (await app`select app.redefinicao_usar(${resumo(t)}, ${s}) as ok`)[0].ok;

test("link de senha: uso único, derruba sessões e os outros links", async () => {
  const a = novoToken(), b = novoToken();
  assert.equal(await pedir(email, a), true);
  assert.equal(await pedir(email, b), true);
  await admin`insert into app.sessao values (${"s" + a}, ${conta}, now() + interval '1 hour')`;
  assert.equal(await usar(a, "nova"), true);
  const [c] = await admin`select senha_hash, trocar_senha from app.conta where id = ${conta}`;
  assert.deepEqual([c.senha_hash, c.trocar_senha], ["nova", false]);
  assert.equal((await admin`select 1 from app.sessao where conta_id = ${conta}`).length, 0);
  assert.equal(await usar(a, "outra"), false);
  assert.equal(await usar(b, "outra"), false);
});

test("link vencido não vale, e há limite de pedidos", async () => {
  const c = novoToken();
  assert.equal(await pedir(email, c), true); // terceiro da hora
  await admin`update app.redefinicao set expira_em = now() - interval '1 minute' where token_hash = ${resumo(c)}`;
  assert.equal(await usar(c, "x"), false);
  assert.equal(await pedir(email, novoToken()), false); // quarto
});

test("e-mail sem conta não gera link, e a aplicação não lê a tabela", async () => {
  assert.equal(await pedir(`ninguem-${process.pid}@teste.local`, novoToken()), false);
  await assert.rejects(app`select * from app.redefinicao`);
});
