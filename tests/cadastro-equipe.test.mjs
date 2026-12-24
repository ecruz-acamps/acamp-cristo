import { test, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const admin = postgres(process.env.DATABASE_ADMIN_URL), app = postgres(process.env.DATABASE_URL);
after(async () => { await admin.end(); await app.end(); });

test("cadastro da equipe: fechado por padrão; confirma uma vez e não sobrescreve", async () => {
  const slug = "eq" + Date.now(), email = `${slug}@teste.local`;
  await admin`insert into app.acampamento (slug, nome) values (${slug}, 'Teste equipe')`;
  const criar = async (token) => (await app`select app.pedido_criar(${slug}, 'Fulano de Tal', ${email}, 'h', ${token}) as ok`)[0].ok;
  assert.equal(await criar(slug + "a"), false);
  await admin`update app.acampamento set cadastro_equipe = true where slug = ${slug}`;
  assert.equal(await criar(slug + "b"), true);
  assert.equal((await app`select * from app.pedido_confirmar(${slug + "b"})`).length, 1);
  assert.equal((await app`select * from app.pedido_confirmar(${slug + "b"})`).length, 0);
  assert.equal(await criar(slug + "c"), false);
  // sem contexto do acampamento, o app não enxerga pedidos
  assert.equal((await app`select * from app.pedido_acesso`).length, 0);
  await admin`delete from app.acampamento where slug = ${slug}`;
});
