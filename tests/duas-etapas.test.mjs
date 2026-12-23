import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { codigo, conferirCodigo, gerarReservas, gerarSegredo, resumoReserva } from "../src/lib/totp.mjs";

test("código confere com o vetor da RFC 6238 e aceita só 30 s de folga", () => {
  const s = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(codigo(s, 1), "287082");
  assert.equal(conferirCodigo(s, "287 082", 59_000), 1);
  assert.equal(conferirCodigo(s, "287082", 89_000), 1);
  assert.equal(conferirCodigo(s, "287082", 150_000), null);
  assert.equal(conferirCodigo(s, "abc", 59_000), null);
  assert.equal(gerarSegredo().length, 32);
});

test("duas etapas no banco: código uma vez só, reserva uma vez só, app não lê a conta", async () => {
  const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
  const app = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  const email = `duas-${process.pid}-${Date.now()}@teste.local`, sessao = "s-" + email;
  const [{ id }] = await admin`insert into app.conta (email, senha_hash) values (${email}, 'x') returning id`;
  try {
    await app`select app.sessao_criar(${sessao}, ${id})`;
    await app`select app.sessao_criar(${sessao + "-outra"}, ${id})`;
    assert.equal((await app`select * from app.totp_buscar(${email})`).length, 0);
    const segredo = gerarSegredo(), reservas = gerarReservas();
    await app`select app.totp_preparar(${sessao}, ${segredo})`;
    assert.equal((await app`select app.totp_ativar(${sessao}, 100, ${reservas.map(resumoReserva)}) as ok`)[0].ok, true);
    assert.equal((await app`select * from app.totp_buscar(${email})`)[0].segredo, segredo);
    assert.equal((await admin`select 1 from app.sessao where conta_id = ${id}`).length, 1);
    // com as duas etapas ligadas, preparar de novo não troca o segredo
    await app`select app.totp_preparar(${sessao}, 'OUTRO')`;
    assert.equal((await app`select * from app.totp_estado(${sessao})`)[0].pendente, null);
    const usar = async (p) => (await app`select app.totp_usar(${id}, ${p}) as ok`)[0].ok;
    assert.deepEqual([await usar(100), await usar(101), await usar(101)], [false, true, false]);
    const reserva = async () => (await app`select app.totp_reserva_usar(${id}, ${resumoReserva(reservas[0].toUpperCase())}) as ok`)[0].ok;
    assert.deepEqual([await reserva(), await reserva()], [true, false]);
    await assert.rejects(app`select totp_segredo from app.conta`);
    await app`select app.totp_desativar(${sessao})`;
    assert.equal((await app`select * from app.totp_buscar(${email})`).length, 0);
  } finally {
    await admin`delete from app.tentativa_login where email = ${email}`;
    await admin`delete from app.conta where id = ${id}`;
    await app.end(); await admin.end();
  }
});
