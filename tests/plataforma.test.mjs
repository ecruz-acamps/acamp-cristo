import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const perfis = JSON.parse(await readFile(new URL("../src/lib/perfis.json", import.meta.url), "utf8"));
const n = process.pid, slug = `plat-${n}`;
let dono, comum;
before(async () => {
  [{ id: dono }] = await admin`insert into app.conta (email, senha_hash, plataforma) values (${`dono${n}@teste.local`}, 'x', true) returning id`;
  [{ id: comum }] = await admin`insert into app.conta (email, senha_hash) values (${`comum${n}@teste.local`}, 'x') returning id`;
});
after(async () => {
  await admin`delete from app.acampamento where slug = ${slug}`;
  await admin`delete from app.conta where email like ${"%" + n + "@teste.local"}`;
  await admin.end(); await app.end();
});

const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.conta_id', ${conta}, true), set_config('app.acampamento_id', '', true)`;
  return fn(tx);
});
const criar = (conta) => como(conta, (tx) => tx`select app.plataforma_criar(${slug}, 'Novo', ${`adm${n}@teste.local`}, 'Adm', 'h', ${tx.json(perfis)}) as id`);

test("só o administrador da plataforma cria, lista e renomeia", async () => {
  await assert.rejects(criar(comum), /sem permissão/);
  assert.equal((await como(comum, (tx) => tx`select * from app.plataforma_listar()`)).length, 0);
  await assert.rejects(como(comum, (tx) => tx`update app.conta set plataforma = true where id = ${comum}`), /permission denied/);

  const [{ id }] = await criar(dono);
  const linha = (await como(dono, (tx) => tx`select * from app.plataforma_listar()`)).find((a) => a.id === id);
  assert.deepEqual([Number(linha.usuarios), linha.administradores], [1, `adm${n}@teste.local`]);
  const [c] = await admin`select (select count(*)::int from app.perfil where acampamento_id = ${id}) as perfis,
    (select count(*)::int from app.modalidade where acampamento_id = ${id}) as modalidades,
    (select trocar_senha from app.conta where email = ${`adm${n}@teste.local`}) as trocar`;
  assert.deepEqual([c.perfis, c.modalidades > 0, c.trocar], [Object.keys(perfis).length, true, true]);
  assert.equal((await como(comum, (tx) => tx`select app.plataforma_renomear(${id}, 'X') as ok`))[0].ok, false);
  assert.equal((await como(dono, (tx) => tx`select app.plataforma_renomear(${id}, 'Outro') as ok`))[0].ok, true);
  // e continua sem enxergar os dados de dentro
  assert.equal((await como(dono, (tx) => tx`select * from app.pessoa`)).length, 0);
});
