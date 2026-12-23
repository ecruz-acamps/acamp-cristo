import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

test("conta do participante: CPF não abre ficha antiga, o link abre, e outro acampamento não vê", async () => {
  const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
  const app = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  const n = `${process.pid}-${Date.now()}`, slug = `part-${n}`, outro = `outro-${n}`, cpf = "52998224725";
  const [a] = await admin`insert into app.acampamento (slug, nome) values (${slug}, 'P') returning id`;
  const [b] = await admin`insert into app.acampamento (slug, nome) values (${outro}, 'O') returning id`;
  const ficha = async (nome, doc, hash) => (await admin`insert into app.pre_ficha
    (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos, acesso_hash)
    values (${a.id}, 'juvenil', ${nome}, '2000-01-01', '48999999999', 'a@b.co', 'X', 'SC', ${admin.json({ cpf: doc })}, '[]', ${hash}) returning id`)[0].id;
  try {
    const antiga = await ficha("Fulano Antigo", cpf, "h-" + n);
    const alheia = await ficha("Outra Pessoa", "11144477735", "h2-" + n);
    const [{ id }] = await app`select app.part_criar(${slug}, ${cpf}, 'p@teste.local', 'x') as id`;
    assert.ok(id);
    assert.equal((await app`select app.part_criar(${slug}, ${cpf}, 'q@teste.local', 'x') as id`)[0].id, null);
    const s = "s-" + n;
    await app`select app.part_sessao_criar(${s}, ${id})`;
    const eu = async (sl = slug) => (await app`select * from app.part_eu(${sl}, ${s})`)[0];
    assert.equal((await eu()).ficha, null); // ter o CPF não basta
    assert.equal(await eu(outro), undefined);
    const vincular = async (h) => (await app`select app.part_vincular(${slug}, ${s}, ${h}) as ok`)[0].ok;
    assert.equal(await vincular("h2-" + n), false); // CPF de outra pessoa
    assert.equal(await vincular("h-" + n), true);
    assert.equal((await eu()).ficha, antiga);
    assert.equal((await app`select app.part_dados(${slug}, ${s}) as d`)[0].d.nome_completo, "Fulano Antigo");
    await assert.rejects(app`select * from app.participante`);
    // equipe sem contexto não vê nem age
    assert.equal((await app`select * from app.part_equipe(${antiga})`).length, 0);
    assert.equal((await app`select app.part_equipe_agir(${alheia}, 'excluir') as ok`)[0].ok, false);
    // redefinir: uma vez só, encerra a sessão
    assert.equal((await app`select app.part_redefinir_pedir(${slug}, ${cpf}, ${"r-" + n}) as e`)[0].e, "p@teste.local");
    assert.equal((await app`select app.part_redefinir_usar(${outro}, ${"r-" + n}, 'y') as ok`)[0].ok, false);
    assert.equal((await app`select app.part_redefinir_usar(${slug}, ${"r-" + n}, 'y') as ok`)[0].ok, true);
    assert.equal((await app`select app.part_redefinir_usar(${slug}, ${"r-" + n}, 'z') as ok`)[0].ok, false);
    assert.equal(await eu(), undefined);
  } finally {
    await admin`delete from app.pre_ficha where acampamento_id = ${a.id}`;
    await admin`delete from app.participante where acampamento_id = ${a.id}`;
    await app.end(); await admin.end();
  }
});
