import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { agir } from "../src/lib/fila.mjs";
import { podeAgirNaFila } from "../src/lib/permissoes.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const sufixo = Date.now().toString(36);
let camp, coord, secretaria, semPerfil, ids;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
async function usuario(nome, permissoes) {
  const [{ id }] = await dono`select app.conta_obter_ou_criar(${nome + sufixo + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${id}, ${nome}) returning id`;
  if (permissoes) {
    const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, ${nome}, ${permissoes}) returning id`;
    await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
  }
  return { conta: id, pessoa: p.id };
}

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${"n" + sufixo}, 'n') returning id`;
  coord = await usuario("coord", ["prefichas.nucleo"]);
  secretaria = await usuario("sec", ["prefichas.ver"]);
  semPerfil = await usuario("nada");
  const [n] = await dono`insert into app.nucleo (acampamento_id, nome) values (${camp}, 'Norte') returning id`;
  await dono`insert into app.nucleo_area (acampamento_id, nucleo_id, uf, cidade) values (${camp}, ${n.id}, 'SC', 'São José')`;
  await dono`insert into app.pessoa_nucleo values (${camp}, ${coord.pessoa}, ${n.id})`;
  ids = [];
  for (const [nome, cidade] of [["Fora Um", "Palhoça"], ["Dentro Dois", "SAO JOSE"]]) {
    const [f] = await como("", (tx) => tx`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos)
      values (${camp}, 'juvenil', ${nome}, '2000-01-01', '48999999999', 'a@b.co', ${cidade}, 'SC', '{}', '[]') returning id`);
    ids.push(f.id);
  }
});
after(async () => { await dono.end(); await app.end(); });

const vistas = (u) => como(u.conta, async (tx) => (await tx`select f.nome_completo as n, p.posicao from app.pre_ficha f
  join app.posicoes() p on p.id = f.id order by p.posicao`).map((r) => `${r.n}:${r.posicao}`));

test("responsável vê só a sua área, com a posição real", async () => {
  assert.deepEqual(await vistas(coord), ["Dentro Dois:2"]);
  assert.deepEqual(await vistas(secretaria), ["Fora Um:1", "Dentro Dois:2"]);
  assert.deepEqual(await vistas(semPerfil), []);
});
test("responsável não lê histórico nem age fora da área", async () => {
  const h = await como(coord.conta, (tx) => tx`select * from app.pre_ficha_historico where pre_ficha_id = ${ids[0]}`);
  assert.equal(h.length, 0);
  assert.equal(await como(coord.conta, (tx) => agir(tx, { acampamentoId: camp, id: ids[0], acao: "observacao", status: "", texto: "x" })), false);
  await assert.rejects(como(coord.conta, (tx) => tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo) values (${camp}, ${ids[0]}, 'observacao')`), /row-level security/);
});
test("quem só consulta não age", () => {
  assert.equal(podeAgirNaFila(["prefichas.ver"]), false);
  assert.equal(podeAgirNaFila(["prefichas.ver", "prefichas.nucleo"]), false);
  assert.equal(podeAgirNaFila(["prefichas.nucleo"]), true);
});
