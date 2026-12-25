import { test, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { aplicar, cifrar, decifrar } from "../src/lib/config.mjs";

const env = { DATABASE_URL: "postgres://u:segredo-do-banco@h/b" };

test("segredo cifrado só abre com a senha do banco", () => {
  const c = cifrar("chave-do-provedor", env);
  assert.ok(!c.includes("chave-do-provedor"));
  assert.equal(decifrar(c, env), "chave-do-provedor");
  assert.equal(decifrar(c, { DATABASE_URL: "postgres://u:outra@h/b" }), null);
});

test("a tela vale sobre o .env, e apagar volta ao .env", () => {
  const e = { ...env }, base = { SMTP_HOST: "do.env" };
  aplicar([{ chave: "SMTP_HOST", valor: "da.tela" }, { chave: "SMTP_SENHA", valor: cifrar("s", env) }], e, base);
  assert.deepEqual([e.SMTP_HOST, e.SMTP_SENHA, e.URL_PUBLICA], ["da.tela", "s", ""]);
  aplicar([], e, base);
  assert.deepEqual([e.SMTP_HOST, e.SMTP_SENHA], ["do.env", ""]);
});

const dono = postgres(process.env.DATABASE_ADMIN_URL), app = postgres(process.env.DATABASE_URL);
after(async () => { await dono.end(); await app.end(); });

test("no banco: só o administrador da plataforma grava, e o app não mexe direto na tabela", async () => {
  const [{ id }] = await dono`insert into app.conta (email, senha_hash) values (${`cfg${Date.now()}@x.org`}, 'h') returning id`;
  const gravar = (valor) => app.begin(async (tx) => {
    await tx`select set_config('app.conta_id', ${id}, true)`;
    return (await tx`select app.config_gravar(${tx.json({ SMTP_DE: valor })}, ${[]}) as ok`)[0].ok;
  });
  assert.equal(await gravar("a@x.org"), false);
  await dono`update app.conta set plataforma = true where id = ${id}`;
  assert.equal(await gravar("a@x.org"), true);
  assert.ok((await app`select * from app.config_ler()`).some((l) => l.valor === "a@x.org"));
  await gravar(null);
  assert.ok(!(await app`select * from app.config_ler()`).some((l) => l.chave === "SMTP_DE"));
  await assert.rejects(app`delete from app.config`, /permission denied/);
  await dono`delete from app.conta where id = ${id}`;
});
