import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { conferirCasal, vincular, vincularPorCpf, tipoCertidao } from "../src/lib/casais.mjs";
import { cpfValido, compativel, validar } from "../src/lib/prefichas.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "c" + Date.now().toString(36);
let camp, senior;
const como = (fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', '', true)`;
  return fn(tx);
});
const ficha = async (nome, cpf, modalidade = "senior", extra = {}) => (await dono`insert into app.pre_ficha
  (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
  values (${camp}, ${modalidade}, ${nome}, '1980-01-01', '48999999999', 'X', 'SC', ${dono.json({ cpf, ...extra })}, '[]') returning id`)[0].id;
const ativa = (id) => como(async (tx) => (await tx`select app.preferencia_ativa(${id}) as p`)[0].p);
const [ANA, BETO, CAIO] = ["52998224725", "11144477735", "39053344705"];
let ana, beto;

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'c') returning id`;
  [{ id: senior }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'senior', 24) returning id`;
  ana = await ficha("Ana Casada", ANA);
  beto = await ficha("Beto Casado", BETO);
});
after(async () => { await dono.end(); await app.end(); });

test("CPF, idade do casal e tipo da certidão", () => {
  assert.equal(cpfValido("529.982.247-25"), true);
  assert.equal(cpfValido("11111111111"), false);
  assert.equal(compativel({ regra: "casais", idade_min: 18 }, 30, "casado"), true);
  assert.equal(compativel({ regra: "casais", idade_min: 18 }, 30, "solteiro"), false);
  const { erros } = validar({ modalidade: "casais", estado_civil: "casado", cpf: ANA, conjuge_cpf: ANA }, [{ valor: "casais", regra: "casais" }], 0);
  assert.match(erros.conjuge_cpf, /diferente/);
  assert.equal(tipoCertidao(Buffer.from("%PDF-1.4")), "application/pdf");
  assert.equal(tipoCertidao(Buffer.from("<html>")), null);
});

test("sem ter feito o Sênior não se inscreve; cônjuge não confirmado não revela nada", async () => {
  assert.match((await como((tx) => conferirCasal(tx, { cpf: ANA, conjugeCpf: BETO }))).erros.modalidade, /Sênior/);
  await dono`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id) values (${camp}, ${senior}, ${ana})`;
  await dono`update app.edicao set encerrada_em = now() where id = ${senior}`;
  const r = await como((tx) => conferirCasal(tx, { cpf: ANA, conjugeCpf: BETO }));
  assert.equal(r.falhaConjuge, true);
  assert.equal(r.erros.conjuge_cpf, (await como((tx) => conferirCasal(tx, { cpf: ANA, conjugeCpf: CAIO }))).erros.conjuge_cpf);
});

test("ligar os cônjuges dá preferência a quem ainda não fez, e desligar tira", async () => {
  await como((tx) => vincular(tx, beto, ana));
  assert.match(await ativa(beto), /24º/);
  assert.equal(await ativa(ana), null);
  await como((tx) => tx`update app.pre_ficha set conjuge_id = null where id in (${ana}, ${beto})`);
  assert.equal(await ativa(beto), null);
});

test("participação do cônjuge cria a preferência, retirar revoga, e ela vence depois de 2 edições", async () => {
  await como((tx) => vincular(tx, beto, ana));
  const [{ id: e25 }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'senior', 25) returning id`;
  await dono`delete from app.preferencia where acampamento_id = ${camp}`;
  await dono`delete from app.participacao where edicao_id = ${senior} and pre_ficha_id = ${ana}`;
  await como((tx) => tx`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id) values (${camp}, ${e25}, ${ana})`);
  assert.match(await ativa(beto), /25º.*27º/);
  await como((tx) => tx`delete from app.participacao where edicao_id = ${e25} and pre_ficha_id = ${ana}`);
  assert.equal(await ativa(beto), null);
  await como((tx) => tx`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id) values (${camp}, ${e25}, ${ana})`);
  await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${camp}, 'senior', 27)`;
  assert.equal(await ativa(beto), null);
});

test("cadastro com o CPF do cônjuge liga as duas fichas", async () => {
  const caio = await ficha("Caio Casado", CAIO, "senior");
  const dani = await ficha("Dani Casada", "15350946056", "senior");
  assert.equal(await como((tx) => vincularPorCpf(tx, dani, CAIO)), true);
  const [c] = await dono`select conjuge_id from app.pre_ficha where id = ${caio}`;
  assert.equal(String(c.conjuge_id), String(dani));
});
