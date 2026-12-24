import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import postgres from "postgres";
import { validar, criarFaixa, cpfValido, remediosPorHorario } from "../src/lib/ficha-online.mjs";
import { gravar, desistir } from "../src/lib/fichas.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "o" + Date.now().toString(36);
let camp, ed, centro, praia, sec, resp;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${camp}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const form = (extra = {}) => ({ nome: "Carla Online", nascimento: "2004-01-20", sexo: "feminino", celular: "(48) 99999-1234", endereco: "Rua A",
  numero_endereco: "1", bairro: "B", cidade: "X", uf: "sc", cpf: "529.982.247-25", camiseta: "M", remedio: "nao", temAlergiaMed: "nao", motivo: "quero",
  resp1_nome: "Mãe", resp1_parentesco: "mãe", resp1_telefone: "48999990000", termo0: "1", assinatura: "carla online", ...extra });
const foto = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
let cartoes;
const enviar = async (n, extra, senha) => {
  const { dados, erros } = validar(form(extra), 1);
  assert.deepEqual(erros, {});
  const [{ r }] = await app`select app.ficha_enviar(${s}, ${"cod" + s}, ${n}, ${senha ?? cartoes[n]}, ${app.json(dados)}, ${foto}) as r`;
  return r;
};
const idDe = async (n) => (await dono`select id from app.ficha_online where edicao_id = ${ed} and numero = ${n}`)[0].id;
const conta = async (nome, perms, nucleo) => {
  const [{ id }] = await dono`select app.conta_obter_ou_criar(${s + nome + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${camp}, ${id}, ${nome}) returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${camp}, ${nome}, ${perms}) returning id`;
  await dono`insert into app.pessoa_perfil values (${camp}, ${p.id}, ${f.id})`;
  if (nucleo) await dono`insert into app.pessoa_nucleo values (${camp}, ${p.id}, ${nucleo})`;
  return id;
};

before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'o') returning id`;
  [{ id: ed }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero, ficha_codigo, ficha_aberta) values (${camp}, 'juvenil', 1, ${"cod" + s}, true) returning id`;
  [{ id: centro }] = await dono`insert into app.nucleo (acampamento_id, nome) values (${camp}, 'Centro') returning id`;
  [{ id: praia }] = await dono`insert into app.nucleo (acampamento_id, nome) values (${camp}, 'Praia') returning id`;
  sec = await conta("sec", ["prefichas.editar"]);
  resp = await conta("resp", ["prefichas.nucleo"], centro);
  await como(sec, async (tx) => { await criarFaixa(tx, camp, ed, centro, 1, 3, randomInt); await criarFaixa(tx, camp, ed, praia, 10, 10, randomInt); });
  cartoes = Object.fromEntries((await dono`select numero, contra_senha from app.ficha_online where edicao_id = ${ed}`).map((x) => [x.numero, x.contra_senha]));
});
after(async () => { await dono.end(); await app.end(); });

test("CPF", () => { assert.ok(cpfValido("52998224725")); assert.ok(!cpfValido("11111111111")); assert.ok(!cpfValido("52998224724")); });
test("público só entra com a contra-senha e o CPF não repete", async () => {
  assert.equal(await enviar(1, {}, "XXXXXXXX"), "fechada");
  assert.equal(await enviar(1), "ok");
  assert.equal(await enviar(2, { nome: "Outra Pessoa", assinatura: "Outra Pessoa" }), "cpf");
  assert.equal((await app`select * from app.ficha_online`).length, 0); // sem contexto não vê nada
});
test("responsável vê e aprova só o próprio núcleo", async () => {
  assert.equal(await enviar(10, { nome: "Da Praia", assinatura: "Da Praia", cpf: "11144477735" }), "ok");
  assert.deepEqual((await como(resp, (tx) => tx`select numero from app.ficha_online order by numero`)).map((x) => x.numero), [1, 2, 3]);
  assert.equal((await como(resp, (tx) => tx`select * from app.ficha_selfie`)).length, 1);
  const praiaId = await idDe(10), id = await idDe(1);
  assert.equal((await como(resp, (tx) => tx`select app.ficha_aprovar(${praiaId}) as r`))[0].r, "negado");
  assert.equal((await como(resp, (tx) => tx`select app.ficha_aprovar(${id}) as r`))[0].r, "ok");
  const [p] = await dono`select p.numero, p.camiseta, f.status, f.nome_completo from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id where p.edicao_id = ${ed}`;
  assert.deepEqual({ ...p }, { numero: 1, camiseta: "M", status: "confirmado", nome_completo: "Carla Online" });
  assert.equal(await enviar(1), "aprovada");
});
test("desistência libera o número; papel não usa cartão preenchido", async () => {
  assert.equal((await como(sec, async (tx) => tx`select app.ficha_desistir(${await idDe(1)}, 'x') as r`))[0].r, "na-edicao");
  const [{ pre_ficha_id }] = await dono`select pre_ficha_id::text from app.ficha_online where id = ${await idDe(1)}`;
  assert.ok(await como(sec, (tx) => desistir(tx, camp, ed, pre_ficha_id, "viagem")));
  const [f] = await dono`select status, dados from app.ficha_online where id = ${await idDe(1)}`;
  assert.deepEqual({ ...f }, { status: "DISPONIVEL", dados: null });
  const papel = (numero, nome) => como(sec, (tx) => gravar(tx, camp, ed, null, { nome, numero, nascimento: "2000-01-01", sexo: "masculino", telefone: "48999990000", cidade: "X", uf: "SC" }));
  await assert.rejects(papel("10", "Papel Dez"), /numero-em-uso/);
  await papel("2", "Papel Dois");
  assert.equal((await dono`select 1 from app.ficha_online where edicao_id = ${ed} and numero = 2`).length, 0);
  assert.equal((await como(resp, async (tx) => tx`select app.ficha_desistir(${await idDe(3)}, 'y') as r`))[0].r, "situacao");
});

test("remédio por horário e alergia a medicamento são exigidos", () => {
  const falta = validar(form({ remedio: "sim", temAlergiaMed: "sim" }), 1).erros;
  assert.ok(falta.medicacao && falta.alergiaMedicacao);
  const { dados, erros } = validar(form({ remedio: "sim", med_noite: "Losartana 50 mg", temAlergiaMed: "sim", alergiaMedicacao: "Dipirona" }), 1);
  assert.equal(erros.medicacao, undefined);
  assert.deepEqual(remediosPorHorario(dados), [["Noite", "Losartana 50 mg"]]);
  assert.equal(dados.alergiaMedicacao, "Dipirona");
});
