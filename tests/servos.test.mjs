import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { valorServo, resumo } from "../src/lib/pagamentos.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "s" + Date.now().toString(36);
let camp, ed, coord, ids = {};
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 's') returning id`;
  [{ id: ed }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'juvenil', 1) returning id`;
  [{ id: coord }] = await dono`select app.conta_obter_ou_criar(${s + "@t.local"}, 'h') as id`;
  const setores = await dono`select id from app.setor where acampamento_id = ${camp} order by ordem limit 2`;
  for (const [chave, nome, setor, funcao, conta] of [["eu", "Coord", 0, "COORDENADOR", coord], ["meu", "Do Meu", 0, "INTEGRANTE", null], ["outro", "De Outro", 1, "INTEGRANTE", null]]) {
    const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${conta}, ${nome}) returning id`;
    const [sv] = await dono`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id, funcao)
      values (${camp}, ${ed}, ${p.id}, ${setores[setor].id}, ${funcao}) returning id`;
    ids[chave] = { servo: sv.id, pessoa: p.id, setor: setores[setor].id };
    if (conta) {
      const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, 'c', '{quadrante.setor}') returning id`;
      await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
    }
  }
});
after(async () => { await dono.end(); await app.end(); });

const nomes = () => como(coord, async (tx) => (await tx`select nome from app.pessoa order by nome`).map((r) => r.nome));

test("coordenador vê só o próprio setor", async () => {
  assert.deepEqual(await nomes(), ["Coord", "Do Meu"]);
  assert.equal((await como(coord, (tx) => tx`select * from app.servo`)).length, 2);
});
test("marca e define camiseta só no próprio setor", async () => {
  const marcar = (x) => como(coord, (tx) => tx`update app.servo set confirmado = true where id = ${ids[x].servo}`);
  assert.equal((await marcar("meu")).count, 1);
  assert.equal((await marcar("outro")).count, 0);
  const cam = async (x) => (await como(coord, (tx) => tx`select app.definir_camiseta(${ids[x].servo}, ${ed}, 'G') as ok`))[0].ok;
  assert.equal(await cam("meu"), true);
  assert.equal(await cam("outro"), false);
});
test("não muda função, não inclui nem apaga", async () => {
  await assert.rejects(como(coord, (tx) => tx`update app.servo set funcao = 'COORDENADOR' where id = ${ids.meu.servo}`), /não altera/);
  assert.equal((await como(coord, (tx) => tx`delete from app.servo where id = ${ids.meu.servo}`)).count, 0);
});
test("coordenador não vê pagamentos nem marca formação", async () => {
  await dono`insert into app.servo_pagamento (servo_id, acampamento_id, pago) values (${ids.meu.servo}, ${camp}, true)`;
  assert.equal((await como(coord, (tx) => tx`select * from app.servo_pagamento`)).length, 0);
  await assert.rejects(como(coord, (tx) => tx`insert into app.servo_pagamento (servo_id, acampamento_id) values (${ids.eu.servo}, ${camp})`), /row-level security/);
  await assert.rejects(como(coord, (tx) => tx`update app.servo set formacao1 = true where id = ${ids.meu.servo}`), /não altera/);
});
test("valor do servo segue a regra do setor", () => {
  const e = { valor_interna: "160.00", valor_externa: "80.00" };
  const v = (setor, funcao = "INTEGRANTE", extra = {}) => valorServo({ setor, funcao, ...extra }, e);
  assert.deepEqual([v("COZINHA"), v("EVANGELIZAÇÃO"), v("LÍDERES"), v("LÍDERES", "COORDENADOR"), v("CONDUÇÃO/PREGADOR"),
    v("COZINHA", "INTEGRANTE", { forma: "ISENTO" }), v("COZINHA", "INTEGRANTE", { valor: "50.00" })], [160, 80, 80, 160, 0, 0, 50]);
  const r = resumo([{ setor: "COZINHA", funcao: "APOIO", pago: true, forma: "PIX" }, { setor: "COZINHA", funcao: "APOIO" },
    { setor: "COZINHA", funcao: "APOIO", forma: "PAGO OUTRA MISSAO" }], e);
  assert.deepEqual([r.esperado, r.arrecadado, r.pagaram, r.devem], [320, 160, 2, 1]);
});
test("cerco: link certo, vagas e fechado", async () => {
  await dono`update app.edicao set cerco_codigo = ${s}, cerco_max = 1 where id = ${ed}`;
  const inscrever = async (x, h, codigo = s) => (await app`select app.cerco_inscrever(${s}, ${codigo}, ${ids[x].servo}, ${h}) as r`)[0].r;
  assert.equal(await inscrever("meu", 3), "fechado");
  await dono`update app.edicao set cerco_aberto = true where id = ${ed}`;
  assert.equal(await inscrever("meu", 3, "errado"), "fechado");
  assert.equal(await inscrever("meu", 3), "ok");
  assert.equal(await inscrever("meu", 3), "ok");
  assert.equal(await inscrever("outro", 3), "lotado");
  assert.equal(await inscrever("outro", 24), "invalido");
  const [{ d }] = await app`select app.cerco_ver(${s}, ${s}) as d`;
  assert.deepEqual(Object.keys(d.servos[0]).sort(), ["hora", "id", "nome", "setor"]);
  await assert.rejects(como(coord, (tx) => tx`update app.servo set cerco_hora = 5 where id = ${ids.meu.servo}`), /não altera/);
});
test("pessoa bloqueada não entra como servo", async () => {
  const [p] = await dono`insert into app.pessoa (acampamento_id, nome, bloqueada_em) values (${camp}, 'Bloq', now()) returning id`;
  const [adm] = await dono`select id from app.perfil where acampamento_id = ${camp} limit 1`;
  await dono`update app.perfil set permissoes = '{*}' where id = ${adm.id}`;
  await assert.rejects(como(coord, (tx) => tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id)
    values (${camp}, ${ed}, ${p.id}, ${ids.eu.setor})`), /bloqueada/);
  await dono`update app.perfil set permissoes = '{quadrante.setor}' where id = ${adm.id}`;
});
test("perde o acesso quando a edição encerra", async () => {
  await dono`update app.edicao set encerrada_em = now() where id = ${ed}`;
  assert.deepEqual(await nomes(), ["Coord"]);
  assert.equal((await como(coord, (tx) => tx`select * from app.servo`)).length, 0);
});
