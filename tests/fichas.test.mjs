import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { gravar, desistir, ler } from "../src/lib/fichas.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "n" + Date.now().toString(36);
let camp, ed, sec, nucleo;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const ficha = (extra = {}) => ({ nome: "Ana Papel", nascimento: "2005-03-10", sexo: "feminino", telefone: "48999990000", cidade: "X", uf: "sc", ...extra });

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'n') returning id`;
  [{ id: ed }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'juvenil', 1) returning id`;
  [{ id: nucleo }] = await dono`insert into app.nucleo (acampamento_id, nome) values (${camp}, 'Centro') returning id`;
  [{ id: sec }] = await dono`select app.conta_obter_ou_criar(${s + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${sec}, 'S') returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, 's', '{prefichas.editar}') returning id`;
  await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
});
after(async () => { await dono.end(); await app.end(); });

test("valida os campos", () => {
  assert.throws(() => ler(ficha({ nascimento: "2005-02-30" })), /nascimento/);
  assert.throws(() => ler(ficha({ uf: "Santa" })), /uf/);
  assert.equal(ler(ficha({ altura: "172" })).part.altura, 1.72);
});
test("cria, numera, não duplica e registra desistência", async () => {
  const gravarF = (id, e) => como(sec, (tx) => gravar(tx, camp, ed, id, e));
  const a = await gravarF(null, ficha({ nucleo, pago: "1", forma: "PIX" }));
  await assert.rejects(gravarF(null, ficha()), /existe/);
  await assert.rejects(gravarF(null, ficha({ nome: "Outra", numero: "1" })), /numero-em-uso/);
  const b = await gravarF(null, ficha({ nome: "Bia Papel" }));
  await gravarF(a, ficha({ nome: "Ana Corrigida", nucleo }));
  const linhas = await dono`select p.numero, f.nome_completo as nome, f.status from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id
    where p.edicao_id = ${ed} order by p.numero`;
  assert.deepEqual(linhas.map((l) => [l.numero, l.nome, l.status]), [[1, "Ana Corrigida", "confirmado"], [2, "Bia Papel", "confirmado"]]);
  assert.equal(await como(sec, (tx) => desistir(tx, camp, ed, a, " ")), false);
  assert.equal(await como(sec, (tx) => desistir(tx, camp, ed, a, "viagem")), true);
  const [d] = await dono`select numero, nucleo, motivo from app.desistencia where edicao_id = ${ed}`;
  assert.deepEqual({ ...d }, { numero: 1, nucleo: "Centro", motivo: "viagem" });
  assert.ok(b);
});
