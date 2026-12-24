import { test, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { avisarFicha, endpointValido } from "../src/lib/avisos.mjs";

const admin = postgres(process.env.DATABASE_ADMIN_URL), app = postgres(process.env.DATABASE_URL);
after(async () => { await admin.end(); await app.end(); });

test("endereço de avisos: só os serviços conhecidos", () => {
  assert.equal(endpointValido("https://fcm.googleapis.com/fcm/send/x"), true);
  assert.equal(endpointValido("https://127.0.0.1/x"), false);
  assert.equal(endpointValido("http://fcm.googleapis.com/x"), false);
});

test("aviso sai sem dado pessoal, só com a opção ligada, e aparelho sumido é apagado", async () => {
  const slug = "av" + Date.now(), sessao = slug + "s";
  const [{ id: a }] = await admin`insert into app.acampamento (slug, nome) values (${slug}, 'Acamp') returning id`;
  const [{ id: p }] = await app`select app.part_criar(${slug}, '12345678901', ${slug + "@t.local"}, 'h') as id`;
  await app`select app.part_sessao_criar(${sessao}, ${p})`;
  const [{ id: f }] = await admin`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos, participante_id)
    values (${a}, 'juvenil', 'Nome Secreto', '2000-01-01', '48999999999', 'X', 'SC', '{}', '[]', ${p}) returning id`;
  const gravar = async () => (await app`select app.part_aviso_gravar(${slug}, ${sessao}, ${"https://fcm.googleapis.com/fcm/send/" + slug}, 'chavechave12', 'authauth1234') as ok`)[0].ok;
  assert.equal(await gravar(), false); // desligado
  await admin`update app.acampamento set avisos_status = true where id = ${a}`;
  assert.equal(await gravar(), true);
  const avisados = [];
  const ouvir = await admin.listen("ficha_status", (id) => avisados.push(id));
  await admin`update app.pre_ficha set status = 'em_contato' where id = ${f}`;
  await new Promise((r) => setTimeout(r, 300));
  await ouvir.unlisten();
  assert.deepEqual(avisados, [String(f)]);
  let corpo = "";
  assert.equal(await avisarFicha(app, f, async (_, c) => { corpo = c; }), 1);
  assert.ok(!corpo.includes("Secreto"));
  assert.equal(await avisarFicha(app, f, async () => { throw Object.assign(new Error("x"), { statusCode: 410 }); }), 0);
  assert.equal((await app`select * from app.push_destinos(${f})`).length, 0);
});
