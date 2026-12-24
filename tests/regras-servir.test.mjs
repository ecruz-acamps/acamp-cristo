import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chamarEvangelizacao } from "../src/lib/chamar.mjs";
import postgres from "postgres";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "r" + Date.now().toString(36);
let camp, ed = [], setores, admin, sec;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const pessoa = async (nome) => (await dono`insert into app.pessoa (acampamento_id, nome) values (${camp}, ${nome}) returning id`)[0].id;
const servir = (p, e, setor = 0, conta = admin) => como(conta, (tx) => tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id)
  values (${camp}, ${ed[e]}, ${p}, ${setores[setor]}) returning id`);
const conta = async (nome, perms) => {
  const [{ id }] = await dono`select app.conta_obter_ou_criar(${s + nome + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${id}, ${nome}) returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, ${nome}, ${perms}) returning id`;
  await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
  return id;
};

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'r') returning id`;
  for (const n of [1, 2, 3, 4]) ed[n] = (await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'juvenil', ${n}) returning id`)[0].id;
  setores = (await dono`select id from app.setor where acampamento_id = ${camp} order by (nome <> 'LÍDERES'), ordem limit 2`).map((x) => x.id);
  admin = await conta("admin", ["*"]);
  sec = await conta("secretaria", ["quadrante.editar"]);
});
after(async () => { await dono.end(); await app.end(); });

test("geladeira barra, esconde o motivo e o administrador libera", async () => {
  const p = await pessoa("Na Geladeira");
  await como(admin, (tx) => tx`insert into app.geladeira (acampamento_id, pessoa_id, ate, motivo, solicitado_por)
    values (${camp}, ${p}, app.hoje() + 30, 'segredo', 'Padre')`);
  await assert.rejects(servir(p, 3), (e) => /geladeira/.test(e.message) && !/segredo/.test(e.message));
  assert.equal((await como(sec, (tx) => tx`select * from app.geladeira`)).length, 0);
  await assert.rejects(como(sec, (tx) => tx`insert into app.liberacao (acampamento_id, edicao_id, pessoa_id, autorizado_por) values (${camp}, ${ed[3]}, ${p}, 'eu mesmo')`), /row-level/);
  await como(admin, (tx) => tx`insert into app.liberacao (acampamento_id, edicao_id, pessoa_id, autorizado_por) values (${camp}, ${ed[3]}, ${p}, 'Padre')`);
  await servir(p, 3);
});
test("líder na edição anterior aberta precisa de liberação; encerrada, não", async () => {
  const p = await pessoa("Foi Lider");
  await servir(p, 1, 0);
  await assert.rejects(servir(p, 2, 1), /líder no 1º/);
  await servir(p, 3, 1); // só a imediatamente anterior conta
  await dono`update app.edicao set encerrada_em = now() where id = ${ed[1]}`;
  await servir(p, 2, 1);
});
test("neocampista de edição aberta não serve, nem liberado, nem voltando a ativo", async () => {
  const p = await pessoa("Jose da Silva");
  const [{ id }] = await servir(p, 4, 1);
  await como(sec, (tx) => tx`update app.servo set status = 'RECUSOU', motivo = 'x' where id = ${id}`);
  const [f] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
    values (${camp}, 'juvenil', 'José  da Silva', '2000-01-01', '48999990000', 'X', 'SC', '{}', '[]') returning id`;
  await dono`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id) values (${camp}, ${ed[2]}, ${f.id})`;
  await como(admin, (tx) => tx`insert into app.liberacao (acampamento_id, edicao_id, pessoa_id, autorizado_por) values (${camp}, ${ed[4]}, ${p}, 'Padre')`);
  await assert.rejects(como(admin, (tx) => tx`update app.servo set status = 'ATIVO' where id = ${id}`), /neocampista/);
});
test("conta as vezes seguidas no mesmo setor, só em edições encerradas", async () => {
  const p = await pessoa("Repete");
  await dono`update app.edicao set encerrada_em = null where id = ${ed[1]}`;
  for (const e of [1, 2]) await dono`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id) values (${camp}, ${ed[e]}, ${p}, ${setores[1]})`;
  const ver = async () => (await como(sec, (tx) => tx`select vezes from app.setor_seguido() where pessoa_id = ${p}`))[0]?.vezes;
  assert.equal(await ver(), undefined);
  await dono`update app.edicao set encerrada_em = now() where id in (${ed[1]}, ${ed[2]})`.catch(() => {});
  assert.equal(await ver(), 2);
});
test("só o administrador geral inclui servos", async () => {
  const p = await pessoa("Novo Sem Permissao");
  await assert.rejects(servir(p, 3, 0, sec), /administrador geral/);
  await servir(p, 3, 1);
});

test("chamar Evangelização traz os neocampistas e conta quem está impedido", async () => {
  await dono`update app.edicao set encerrada_em = now() where id = ${ed[4]}`;
  const [{ id: destino }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'juvenil', 9) returning id`;
  for (const [n, nome] of [[1, "Neo Um"], [2, "Neo Frio"]]) {
    const [f] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos, acesso_hash)
      values (${camp}, 'juvenil', ${nome}, '2005-01-01', '48999990000', 'x@y.co', 'C', 'SC', '{}', '[]', ${s + nome}) returning id`;
    await dono`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id, numero) values (${camp}, ${ed[4]}, ${f.id}, ${n})`;
  }
  const frio = await pessoa("Neo Frio");
  await como(admin, (tx) => tx`insert into app.geladeira (acampamento_id, pessoa_id, ate, motivo, solicitado_por) values (${camp}, ${frio}, app.hoje() + 9, 'xxx', 'Padre')`);
  const r = await como(admin, (tx) => chamarEvangelizacao(tx, camp, ed[4], destino));
  assert.deepEqual([r.total, r.adicionados, r.barrados.length], [2, 1, 1]);
  assert.equal((await como(admin, (tx) => chamarEvangelizacao(tx, camp, ed[4], destino))).jaEstavam, 1);
});
