import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "w" + Date.now().toString(36);
let camp, outro;
const u = {};
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const criar = async (acamp, chave, permissoes, conta) => {
  const [{ id }] = conta ? [{ id: conta }] : await dono`select app.conta_obter_ou_criar(${s + chave.toLowerCase() + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${acamp}, ${id}, ${chave}) returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${acamp}, ${chave}, ${permissoes}) returning id`;
  await dono`insert into app.pessoa_perfil values (${acamp}, ${p.id}, ${f.id})`;
  return (u[chave] = { conta: id, pessoa: p.id, perfil: f.id });
};
const redefinir = async (quem, alvo) => (await como(u[quem].conta, (tx) => tx`select app.senha_redefinir(${u[alvo].pessoa}, 'novo') as ok`))[0].ok;

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s + "a"}, 'a') returning id`;
  [{ id: outro }] = await dono`insert into app.acampamento (slug, nome) values (${s + "b"}, 'b') returning id`;
  await criar(camp, "admin", ["*"]);
  await criar(camp, "gestor", ["usuarios.gerenciar", "quadrante.ver"]);
  await criar(camp, "comum", ["quadrante.ver"]);
  await criar(camp, "sec", ["quadrante.editar"]);
  await criar(camp, "doisAcamps", ["quadrante.ver"]);
  await criar(outro, "doisOutro", ["*"], u.doisAcamps.conta);
});
after(async () => { await dono.end(); await app.end(); });

test("redefinir senha respeita os limites", async () => {
  assert.equal(await redefinir("sec", "comum"), false);
  assert.equal(await redefinir("gestor", "admin"), false);
  assert.equal(await redefinir("admin", "doisAcamps"), false);
  assert.equal(await redefinir("admin", "admin"), false);
  assert.equal(await redefinir("gestor", "comum"), true);
  const [c] = await dono`select senha_hash, trocar_senha from app.conta where id = ${u.comum.conta}`;
  assert.deepEqual({ ...c }, { senha_hash: "novo", trocar_senha: true });
});
test("sem gerenciar usuários, não muda perfil nem vínculo de login", async () => {
  await assert.rejects(como(u.sec.conta, (tx) => tx`insert into app.pessoa_perfil values (${camp}, ${u.sec.pessoa}, ${u.admin.perfil})`), /row-level security/);
  assert.equal((await como(u.sec.conta, (tx) => tx`update app.perfil set permissoes = '{*}' where id = ${u.sec.perfil}`)).count, 0);
  await assert.rejects(como(u.sec.conta, (tx) => tx`update app.pessoa set conta_id = null where id = ${u.admin.pessoa}`), /gerencia usuários/);
});
test("trocar a senha derruba as outras sessões", async () => {
  for (const t of ["1", "2"]) await app`select app.sessao_criar(${s + t}, ${u.comum.conta})`;
  assert.equal((await app`select app.senha_trocar(${s + "1"}, 'h2') as ok`)[0].ok, true);
  assert.equal((await app`select * from app.sessao_dados(${s + "1"})`)[0].trocar, false);
  assert.equal((await app`select * from app.sessao_dados(${s + "2"})`).length, 0);
});
