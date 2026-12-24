import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { incluir, encerrar, reabrir } from "../src/lib/edicoes.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "m" + Date.now().toString(36);
let camp, ed = [], admin, restrito, pid, ficha;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const conta = async (nome, perms) => {
  const [{ id }] = await dono`select app.conta_obter_ou_criar(${s + nome + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${id}, ${nome}) returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, ${nome}, ${perms}) returning id`;
  await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
  return [id, p.id];
};
const vistas = (c) => como(c, (tx) => tx`select numero from app.edicao order by numero`).then((r) => r.map((x) => x.numero));

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'm') returning id`;
  for (const n of [1, 2]) ed[n] = (await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'juvenil', ${n}) returning id`)[0].id;
  [admin] = await conta("admin", ["*"]);
  [restrito, pid] = await conta("restrito", ["prefichas.ver", "prefichas.editar"]);
});
after(async () => { await dono.end(); await app.end(); });

test("sem missão marcada vê todas; com marcação, só as liberadas; só o administrador geral marca", async () => {
  assert.deepEqual(await vistas(restrito), [1, 2]);
  await assert.rejects(como(restrito, (tx) => tx`insert into app.pessoa_edicao values (${camp}, ${pid}, ${ed[1]})`), /row-level/);
  await como(admin, (tx) => tx`insert into app.pessoa_edicao values (${camp}, ${pid}, ${ed[1]})`);
  assert.deepEqual(await vistas(restrito), [1]);
  assert.deepEqual(await vistas(admin), [1, 2]);
  await como(restrito, (tx) => tx`delete from app.pessoa_edicao where pessoa_id = ${pid}`);
  assert.deepEqual(await vistas(restrito), [1]); // não consegue se liberar apagando a marcação
});

test("missão criada por quem é restrito fica visível para ele", async () => {
  await como(restrito, (tx) => tx`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'juvenil', 3)`);
  assert.deepEqual(await vistas(restrito), [1, 3]);
});

test("ficha em missão aberta oculta não entra em outra", async () => {
  [{ id: ficha }] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos, status)
    values (${camp}, 'juvenil', 'Fulano de Tal', '2000-01-01', '48999999999', 'X', 'SC', '{}', '[]', 'confirmado') returning id`;
  assert.equal(await como(admin, (tx) => incluir(tx, camp, ed[2], ficha)), true);
  assert.equal((await como(restrito, (tx) => tx`select 1 from app.participacao`)).length, 0);
  assert.equal(await como(restrito, (tx) => incluir(tx, camp, ed[1], ficha)), false);
});

test("cartão online volta a não preenchido quando a pessoa sai da missão", async () => {
  const [n] = await dono`insert into app.nucleo (acampamento_id, nome) values (${camp}, 'N') returning id`;
  const [c] = await dono`insert into app.ficha_online (acampamento_id, edicao_id, numero, nucleo_id, contra_senha, status, dados, pre_ficha_id)
    values (${camp}, ${ed[2]}, 7, ${n.id}, 'ABCD1234', 'APROVADA', '{"nome":"Fulano"}', ${ficha}) returning id`;
  await como(admin, (tx) => tx`delete from app.participacao where edicao_id = ${ed[2]} and pre_ficha_id = ${ficha}`);
  const [depois] = await dono`select status, contra_senha, dados, pre_ficha_id from app.ficha_online where id = ${c.id}`;
  assert.deepEqual({ ...depois }, { status: "DISPONIVEL", contra_senha: "ABCD1234", dados: null, pre_ficha_id: null });
});

test("encerrar e reabrir: só o administrador, e o status volta", async () => {
  await como(admin, (tx) => incluir(tx, camp, ed[1], ficha));
  await assert.rejects(como(restrito, (tx) => encerrar(tx, camp, ed[1])), /Só o administrador/);
  assert.equal(await como(admin, (tx) => encerrar(tx, camp, ed[1])), true);
  await assert.rejects(como(restrito, (tx) => reabrir(tx, camp, ed[1])), /administrador geral/);
  assert.equal(await como(admin, (tx) => reabrir(tx, camp, ed[1])), true);
  const [f] = await dono`select status from app.pre_ficha where id = ${ficha}`;
  assert.equal(f.status, "confirmado");
});
