import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { gravar } from "../src/lib/fichas.mjs";
import { retirar } from "../src/lib/edicoes.mjs";

const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const n = process.pid;
let a, conta, edicao, nucleo, modalidade;
before(async () => {
  [{ id: a }] = await admin`insert into app.acampamento (slug, nome) values (${`lig-${n}`}, 'Lig') returning id`;
  [{ id: conta }] = await admin`insert into app.conta (email, senha_hash) values (${`lig${n}@teste.local`}, 'x') returning id`;
  const [p] = await admin`insert into app.pessoa (acampamento_id, conta_id, nome) values (${a}, ${conta}, 'Adm') returning id`;
  const [perfil] = await admin`insert into app.perfil (acampamento_id, nome, permissoes) values (${a}, 'Administrador', '{*}') returning id`;
  await admin`insert into app.pessoa_perfil values (${a}, ${p.id}, ${perfil.id})`;
  [{ valor: modalidade }] = await admin`select valor from app.modalidade where acampamento_id = ${a} and regra = 'idade' order by ordem limit 1`;
  [{ id: edicao }] = await admin`insert into app.edicao (acampamento_id, modalidade, numero) values (${a}, ${modalidade}, 1) returning id`;
  [{ id: nucleo }] = await admin`insert into app.nucleo (acampamento_id, nome) values (${a}, 'N') returning id`;
});
after(async () => {
  for (const t of ["comprovante", "ficha_online", "participacao", "pre_ficha_historico", "pre_ficha", "edicao", "auditoria"])
    await admin`delete from ${admin("app." + t)} where acampamento_id = ${a}`;
  await admin`delete from app.acampamento where id = ${a}`;
  await admin`delete from app.conta where id = ${conta}`;
  await admin.end(); await app.end();
});

const como = (fn) => app.begin(async (tx) => {
  await tx`select set_config('app.conta_id', ${conta}, true), set_config('app.acampamento_id', ${a}, true)`;
  return fn(tx);
});
const dados = (nome, cpf) => ({ nome, nascimento: "2010-01-01", sexo: "masculino", cpf, celular: "48999990000", cidade: "Palhoça", uf: "SC", altura: "1.70", peso: "60", camiseta: "M" });
const part = async (pre) => (await admin`select pago, pagamento_forma from app.participacao where edicao_id = ${edicao} and pre_ficha_id = ${pre}`)[0];

test("aprovar acha a pré-ficha pelo CPF, leva o pagamento e retirar libera o cartão", async () => {
  const [{ id: antiga }] = await admin`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
    values (${a}, ${modalidade}, 'Nome Escrito Diferente', '2010-01-02', '48999990000', 'Palhoça', 'SC', ${admin.json({ cpf: "529.982.247-25" })}, '[]') returning id`;
  const [{ id: cartao }] = await admin`insert into app.ficha_online (acampamento_id, edicao_id, numero, nucleo_id, contra_senha, status, dados, termos_aceitos, enviada_em)
    values (${a}, ${edicao}, 7, ${nucleo}, 'ABCD2345', 'ENVIADA', ${admin.json(dados("Nome Da Ficha", "52998224725"))}, '[]', now()) returning id`;
  await admin`update app.ficha_online set pago_conferido_em = now() where id = ${cartao}`;

  assert.equal((await como((tx) => tx`select app.ficha_aprovar(${cartao}) as r`))[0].r, "ok");
  assert.equal((await admin`select count(*)::int as q from app.pre_ficha where acampamento_id = ${a}`)[0].q, 1);
  assert.deepEqual({ ...(await part(antiga)) }, { pago: true, pagamento_forma: null });

  const conferido = (v) => como((tx) => tx`update app.ficha_online set pago_conferido_em = ${v} where id = ${cartao}`);
  await conferido(null);
  assert.equal((await part(antiga)).pago, false);

  await admin`insert into app.comprovante (acampamento_id, ficha_id, celular, mensagem_id, tipo, dados) values (${a}, ${cartao}, '48999990000', ${`m${n}`}, 'image/png', '\\x01')`;
  assert.equal((await part(antiga)).pagamento_forma, "PIX");
  await conferido(new Date());
  assert.equal((await part(antiga)).pago, true, "o comprovante do WhatsApp vale para o PIX");

  const fila = async () => (await admin`select status, entrada_fila_em from app.pre_ficha where id = ${antiga}`)[0];
  const antes = await fila();
  assert.equal(antes.status, "confirmado");
  assert.equal(await como((tx) => retirar(tx, a, edicao, antiga)), true);
  const depois = await fila();
  assert.deepEqual([depois.status, +depois.entrada_fila_em], ["aguardando", +antes.entrada_fila_em]);
  const [c] = await admin`select status, pre_ficha_id, dados from app.ficha_online where id = ${cartao}`;
  assert.deepEqual([c.status, c.pre_ficha_id, c.dados], ["DISPONIVEL", null, null]);
  const [s] = await admin`select ficha_id from app.comprovante where acampamento_id = ${a}`;
  const [f] = await admin`select pago_conferido_em from app.ficha_online where id = ${cartao}`;
  assert.deepEqual([s.ficha_id, f.pago_conferido_em], [null, null], "nada fica para o próximo dono do cartão");
});

test("ficha de papel avisa quando o CPF já está na fila", async () => {
  await assert.rejects(como((tx) => gravar(tx, a, edicao, null, { ...dados("Outro Nome", "52998224725"), telefone: "48999990000" })), /campo:existe:/);
});
