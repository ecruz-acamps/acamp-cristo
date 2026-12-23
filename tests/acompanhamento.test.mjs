import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "l" + Date.now().toString(36);
let camp;

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'l') returning id`;
  for (const [n, h] of [["Um Teste", "h1" + s], ["Dois Teste", "h2" + s]])
    await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos, acesso_hash)
      values (${camp}, 'juvenil', ${n}, '2000-01-01', '48999999999', 'a@b.co', 'X', 'SC', '{}', '[]', ${h})`;
});
after(async () => { await dono.end(); await app.end(); });

const ver = async (h, slug = s) => (await app`select * from app.acomp_ver(${slug}, ${h})`)[0];

test("o link mostra só a própria ficha, com a posição", async () => {
  const f = await ver("h2" + s);
  assert.equal(f.nome, "Dois Teste");
  assert.equal(Number(f.posicao), 2);
  assert.equal(await ver("errado"), undefined);
  assert.equal(await ver("h2" + s, "outro"), undefined);
});
test("atualiza o próprio contato e desiste", async () => {
  const [a] = await app`select app.acomp_atualizar(${s}, ${"h1" + s}, '48988887777', 'n@b.co', 'Y', 'SC', ${app.json({ bairro: "Centro" })}) as ok`;
  assert.equal(a.ok, true);
  assert.equal((await ver("h1" + s)).bairro, "Centro");
  assert.equal((await app`select app.acomp_desistir(${s}, ${"h1" + s}) as ok`)[0].ok, true);
  assert.equal((await ver("h1" + s)).posicao, null);
  assert.equal(Number((await ver("h2" + s)).posicao), 1);
  assert.equal((await app`select app.acomp_desistir(${s}, ${"h1" + s}) as ok`)[0].ok, false);
});
