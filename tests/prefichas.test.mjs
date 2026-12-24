import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { validar, compativel } from "../src/lib/prefichas.mjs";
import { agir } from "../src/lib/fila.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const sufixo = Date.now().toString(36);
let A, B;
const como = (t, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${t}, true), set_config('app.conta_id', '', true)`;
  return fn(tx);
});
const inscrever = (t, nome) => como(t, async (tx) => (await tx`insert into app.pre_ficha
  (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos, criado_em, status)
  values (${t}, 'juvenil', ${nome}, '2000-01-01', '48999999999', 'a@b.co', 'X', 'SC', '{}', '[]', '2000-01-01', 'confirmado') returning *`)[0]);
const fila = (t) => como(t, async (tx) => (await tx`select nome_completo from app.fila order by posicao`).map((r) => r.nome_completo));
const acao = (t, id, a, texto = "motivo") => como(t, (tx) => agir(tx, { acampamentoId: t, id, acao: a, status: "", texto }));
let um, dois;

before(async () => {
  for (const n of ["fa", "fb"]) {
    const [a] = await dono`insert into app.acampamento (slug, nome) values (${n + sufixo}, ${n}) returning id`;
    n === "fa" ? (A = a.id) : (B = a.id);
  }
  um = await inscrever(A, "Primeiro Teste"); dois = await inscrever(A, "Segundo Teste"); await inscrever(B, "Outro Acampamento");
});
after(async () => { await dono.end(); await app.end(); });

test("aplicação não escolhe data nem status", () => {
  assert.ok(um.criado_em.getFullYear() > 2000);
  assert.equal(um.status, "aguardando");
});
test("cada acampamento tem a sua fila", async () => {
  assert.deepEqual(await fila(A), ["Primeiro Teste", "Segundo Teste"]);
  assert.deepEqual(await fila(B), ["Outro Acampamento"]);
});
test("ninguém adianta posição", async () => {
  await assert.rejects(como(A, (tx) => tx`update app.pre_ficha set entrada_fila_em = '2000-01-01' where id = ${um.id}`), /só pode ir para o fim/);
});
test("segunda recusa manda para o fim", async () => {
  await acao(A, um.id, "recusa");
  assert.equal((await fila(A))[0], "Primeiro Teste");
  await acao(A, um.id, "recusa");
  assert.deepEqual(await fila(A), ["Segundo Teste", "Primeiro Teste"]);
});
test("não age em ficha de outro acampamento", async () => {
  assert.equal(await acao(B, dois.id, "fim_da_fila"), false);
});
test("histórico não se altera", async () => {
  await assert.rejects(como(A, (tx) => tx`update app.pre_ficha_historico set texto = 'x'`), /permission denied/);
});
test("idade e menor de idade", () => {
  assert.equal(compativel({ regra: "senior", idade_min: 30 }, 22, "casado"), true);
  assert.equal(compativel({ regra: "idade", idade_min: 18, idade_max: 30 }, 40, "solteiro"), false);
  const { erros } = validar({ data_nascimento: `${new Date().getFullYear() - 15}-01-01` }, [], 1);
  assert.ok(erros.responsavel_nome && erros.aceite_0);
});

test("retirar da fila exige justificativa; só volta mudando o status", async () => {
  assert.equal(await acao(A, um.id, "retirar", "curto"), false);
  assert.equal(await acao(A, um.id, "retirar", "Já fez o Juvenil em Curitiba"), true);
  assert.equal(await acao(A, um.id, "retirar", "Já fez o Juvenil em Curitiba"), false);
  const [f] = await como(A, (tx) => tx`select status from app.pre_ficha where id = ${um.id}`);
  assert.equal(f.status, "retirado");
  assert.equal(await como(A, (tx) => agir(tx, { acampamentoId: A, id: um.id, acao: "status", status: "aguardando", texto: "" })), true);
});

test("troca de modalidade respeita a regra e tira a ficha da revisão", async () => {
  const { paraRevisar, revisarModalidade } = await import("../src/lib/modalidade.mjs");
  await como(A, (tx) => tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto) values (${A}, ${um.id}, 'observacao', 'revisar modalidade')`);
  assert.ok((await como(A, paraRevisar)).some((f) => f.id === String(um.id)));
  assert.match(await como(A, (tx) => revisarModalidade(tx, A, um.id, "casais")), /Casais/);
  const [{ modalidade }] = await como(A, (tx) => tx`select modalidade from app.pre_ficha where id = ${um.id}`);
  assert.equal(await como(A, (tx) => revisarModalidade(tx, A, um.id, modalidade)), null);
  assert.ok(!(await como(A, paraRevisar)).some((f) => f.id === String(um.id)));
});
