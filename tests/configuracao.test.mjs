import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "c" + Date.now().toString(36);
let camp, outro, admin, secretaria, pessoa;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s + "a"}, 'a') returning id`;
  [{ id: outro }] = await dono`insert into app.acampamento (slug, nome) values (${s + "b"}, 'b') returning id`;
  const criar = async (email, permissoes) => {
    const [{ id }] = await dono`select app.conta_obter_ou_criar(${email}, 'h') as id`;
    const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${id}, ${email}) returning id`;
    const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, ${email}, ${permissoes}) returning id`;
    await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
    return id;
  };
  admin = await criar(s + "adm@t.local", ["*"]);
  secretaria = await criar(s + "sec@t.local", ["quadrante.editar"]);
  [{ id: pessoa }] = await dono`insert into app.pessoa (acampamento_id, nome) values (${camp}, 'Fulano') returning id`;
});
after(async () => { await dono.end(); await app.end(); });

test("só quem configura altera termos, tribos e modalidades", async () => {
  const mudar = (c) => como(c, (tx) => tx`update app.acampamento set nome = 'novo' where id = ${camp}`);
  assert.equal((await mudar(secretaria)).count, 0);
  assert.equal((await mudar(admin)).count, 1);
  assert.equal((await como(secretaria, (tx) => tx`update app.tribo set ativa = false`)).count, 0);
  assert.equal((await como(secretaria, (tx) => tx`update app.modalidade set idade_min = 1`)).count, 0);
  await assert.rejects(como(secretaria, (tx) => tx`insert into app.setor (acampamento_id, nome) values (${camp}, 'X')`), /row-level security/);
  assert.equal((await como(admin, (tx) => tx`update app.tribo set ativa = false`)).count, 7);
});
test("não altera outro acampamento", async () => {
  assert.equal((await como(admin, (tx) => tx`update app.acampamento set nome = 'x' where id = ${outro}`)).count, 0);
});
test("setores com regra não são renomeados nem apagados", async () => {
  await assert.rejects(como(admin, (tx) => tx`delete from app.setor where nome = 'LÍDERES'`), /regras do sistema/);
  await assert.rejects(como(admin, (tx) => tx`update app.setor set nome = 'Y' where nome = 'EVANGELIZAÇÃO'`), /regras do sistema/);
  assert.equal((await como(admin, (tx) => tx`delete from app.setor where nome = 'TEATRO'`)).count, 1);
});
test("só o administrador bloqueia", async () => {
  const bloquear = (c) => como(c, (tx) => tx`update app.pessoa set bloqueada_em = now() where id = ${pessoa}`);
  await assert.rejects(bloquear(secretaria), /administrador/);
  assert.equal((await bloquear(admin)).count, 1);
});
