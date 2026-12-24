import { test, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { conferirSenha } from "../src/lib/senha.mjs";
import { concluir, conferir, enderecoRetorno, exigeExterno, iniciar, provedores } from "../src/lib/sso.mjs";

const T = "11111111-2222-3333-4444-555555555555";
const env = { URL_PUBLICA: "https://acamp.exemplo.org/", GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s", GOOGLE_DOMINIO: "exemplo.org",
  ENTRA_TENANT_ID: T, ENTRA_CLIENT_ID: "m", ENTRA_CLIENT_SECRET: "s", SSO_OBRIGATORIO_ADMIN: "1", CONTA_EMERGENCIA: "socorro@exemplo.org" };
const [g, m] = provedores(env);
const exp = Math.floor(Date.now() / 1000) + 300;
const google = { iss: g.emissor, aud: "g", exp, nonce: "n", sub: "1", email: "Ana@exemplo.org", email_verified: true, hd: "exemplo.org" };
const ms = { iss: m.emissor, aud: "m", exp, nonce: "n", sub: "2", tid: T, preferred_username: "bia@exemplo.org", email: "outro@vitima.org" };

test("configuração: sem locatário específico ou sem https não há login externo", () => {
  assert.equal(provedores({ ...env, ENTRA_TENANT_ID: "common" }).length, 1);
  assert.equal(enderecoRetorno("google", env), "https://acamp.exemplo.org/api/sso/google/retorno");
  assert.equal(enderecoRetorno("google", { URL_PUBLICA: "http://192.168.0.10:4005" }), null);
  const { url } = iniciar(g, "https://x/r");
  assert.match(url, /code_challenge_method=S256/);
  assert.match(url, /hd=exemplo\.org/);
});

test("resposta do provedor: confere emissor, destino, validade, nonce, organização e e-mail", () => {
  assert.equal(conferir(g, google, "n").email, "ana@exemplo.org");
  assert.equal(conferir(m, ms, "n").email, "bia@exemplo.org"); // ignora o campo "email" editável
  for (const ruim of [{ iss: "x" }, { aud: "x" }, { exp: 1 }, { nonce: "x" }, { email_verified: false }, { hd: "outra.org" }, { hd: undefined }, { sub: "" }])
    assert.throws(() => conferir(g, { ...google, ...ruim }, "n"), /recusado/, JSON.stringify(ruim));
  assert.throws(() => conferir(m, { ...ms, tid: "x" }, "n"), /organização/);
});

test("troca o código com PKCE e recusa erro do provedor", async () => {
  let enviado;
  const id_token = `a.${Buffer.from(JSON.stringify(google)).toString("base64url")}.c`;
  const dados = { codigo: "c", retorno: "r", verificador: "v", nonce: "n" };
  const r = await concluir(g, dados, async (_, o) => { enviado = o.body; return { ok: true, json: async () => ({ id_token }) }; });
  assert.equal(r.sujeito, "1");
  assert.equal(enviado.get("code_verifier"), "v");
  await assert.rejects(concluir(g, dados, async () => ({ ok: false, status: 400 })), /400/);
});

test("obrigação para administradores poupa a conta de emergência e quem não administra", () => {
  assert.equal(exigeExterno("ana@exemplo.org", true, env), true);
  assert.equal(exigeExterno("socorro@exemplo.org", true, env), false);
  assert.equal(exigeExterno("ana@exemplo.org", false, env), false);
  assert.equal(exigeExterno("ana@exemplo.org", true, { ...env, CONTA_EMERGENCIA: "" }), false);
  assert.equal(exigeExterno("ana@exemplo.org", true, { ...env, URL_PUBLICA: "" }), false);
});

const dono = postgres(process.env.DATABASE_ADMIN_URL), app = postgres(process.env.DATABASE_URL);
after(async () => { await dono.end(); await app.end(); });

test("no banco: só conta existente, vínculo fixo no identificador e senha provisória invalidada", async () => {
  const email = `sso${Date.now()}@exemplo.org`;
  const [{ id }] = await dono`insert into app.conta (email, senha_hash, trocar_senha) values (${email}, 'h', true) returning id`;
  let n = 0;
  const entrar = async (sujeito, e) => (await app`select app.externo_entrar('google', ${sujeito}, ${e}, ${email + n++}) as c`)[0].c;
  assert.equal(await entrar(email + "s", "ninguem@exemplo.org"), null);
  assert.equal(await entrar(email + "s", email), id);
  assert.equal(await entrar("outra pessoa" + email, email), null); // e-mail reaproveitado
  await dono`update app.conta set email = ${"novo" + email} where id = ${id}`;
  assert.equal(await entrar(email + "s", "novo" + email), id);
  const [c] = await dono`select senha_hash, trocar_senha from app.conta where id = ${id}`;
  assert.deepEqual({ ...c }, { senha_hash: "externo", trocar_senha: false });
  assert.equal(await conferirSenha("externo", c.senha_hash), false);
  assert.equal((await app`select app.conta_administra(${id}) as a`)[0].a, false);
  await assert.rejects(app`select * from app.conta_externa`, /permission denied/);
});
