import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { encerrar, incluir } from "../src/lib/edicoes.mjs";
import { conferir, lerPlanilha, modeloCsv } from "../src/lib/importacao.mjs";
import { nuncaServiram } from "../src/lib/nunca-serviram.mjs";
import { planilha } from "../src/lib/planilha.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const s = "i" + Date.now().toString(36);
let A, admin, secretaria;
const como = (conta, fn) => app.begin(async (tx) => {
  await tx`select set_config('app.acampamento_id', ${A}, true), set_config('app.conta_id', ${conta}, true)`;
  return fn(tx);
});
const conta = async (nome, permissoes) => {
  const [{ id }] = await dono`select app.conta_obter_ou_criar(${s + nome + "@t.local"}, 'h') as id`;
  const [p] = await dono`insert into app.pessoa (acampamento_id, conta_id, nome) values (${A}, ${id}, ${nome}) returning id`;
  const [f] = await dono`insert into app.perfil (acampamento_id, nome, permissoes) values (${A}, ${nome}, ${permissoes}) returning id`;
  await dono`insert into app.pessoa_perfil values (${A}, ${p.id}, ${f.id})`;
  return id;
};
before(async () => {
  [{ id: A }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'a') returning id`;
  admin = await conta("admin", ["*"]);
  secretaria = await conta("secretaria", ["prefichas.ver", "prefichas.editar", "quadrante.ver", "quadrante.editar"]);
});
after(async () => { await dono.end(); await app.end(); });

const CAB = "Nome;CPF;Data de nascimento;Sexo;Estado civil;Telefone;Cidade;Estado;Data da Pré-Ficha;Aguardando Acampamento;Onde Fui Campista";
const CSV = [CAB,
  "Ana Fila;;10/05/1980;Feminino;Solteira;(48) 99999-0001;Palhoça;SC;02/03/2024;Sênior;",
  "Beto Antigo;;11/06/1975;Masculino;Casado;(48) 99999-0002;Palhoça;SC;;;16º Sênior - São Padre Pio (Vermelha)",
  "Ana Fila;;10/05/1980;Feminino;Solteira;(48) 99999-0001;Palhoça;SC;02/03/2024;Sênior;",
  "Sem Data;;32/13/1980;Feminino;Solteira;(48) 99999-0003;Palhoça;SC;02/03/2024;Sênior;"].join("\r\n");

test("planilha sem as colunas obrigatórias é recusada", () => {
  assert.throws(() => lerPlanilha(Buffer.from("Nome;Telefone\r\nx;1")), /Faltam colunas/);
  assert.match(modeloCsv(), /Data da Pré-Ficha/);
});

test("lê Excel como lê CSV", async () => {
  const bytes = await planilha([{ nome: "x", titulo: CAB.split(";")[0], colunas: [["a", 10]], linhas: [] }]);
  assert.throws(() => lerPlanilha(Buffer.from(bytes)), /Faltam colunas|cabeçalho/);
});

let lote;
test("confere, importa com a data original e não deixa a secretaria importar", async () => {
  const r = await como(admin, (tx) => conferir(tx, lerPlanilha(Buffer.from(CSV, "utf8"))));
  assert.deepEqual([r.resumo.importar, r.resumo.ignoradas, r.resumo.fora, r.resumo.edicoesNovas], [2, 1, 1, 1]);
  await assert.rejects(como(secretaria, (tx) => tx`insert into app.importacao (acampamento_id, arquivo) values (${A}, 'x')`), /row-level security/);
  [{ id: lote }] = await como(admin, (tx) => tx`insert into app.importacao (acampamento_id, arquivo) values (${A}, 'fila.csv') returning id`);
  const aplicar = (c) => como(c, (tx) => tx`select app.importacao_aplicar(${lote}, ${tx.json(r.fichas)}, ${tx.json(r.resumo)}, ${tx.json(r.pendencias)}) as n`);
  await assert.rejects(aplicar(secretaria), /Só o administrador/);
  assert.equal((await aplicar(admin))[0].n, 2);
  assert.equal((await aplicar(admin))[0].n, -1);
  const fichas = await dono`select nome_completo, status, (criado_em at time zone 'America/Sao_Paulo')::date::text as dia from app.pre_ficha where acampamento_id = ${A} order by nome_completo`;
  assert.deepEqual([fichas[0].nome_completo, fichas[0].status, fichas[0].dia], ["Ana Fila", "aguardando", "2024-03-02"]);
  assert.equal(fichas[1].status, "participou");
  const [p] = await dono`select t.nome, e.numero, e.encerrada_em from app.participacao p join app.edicao e on e.id = p.edicao_id join app.tribo t on t.id = p.tribo_id where p.acampamento_id = ${A}`;
  assert.equal(p.numero, 16);
  assert.ok(p.encerrada_em);
  assert.match(p.nome, /^Vermelh/);
});

test("nunca serviram: sai da lista quem serviu numa missão encerrada", () => {
  const campistas = [{ ficha: "1", nome: "Ana Silva", cpf: "" }, { ficha: "2", nome: "Beto", cpf: "" }, { ficha: "3", nome: "Caio", cpf: "" }];
  const pessoas = [{ id: "a", nome: "ANA SILVA" }, { id: "b", nome: "Beto" }];
  const r = nuncaServiram(campistas, pessoas, [
    { pessoa_id: "a", status: "ATIVO", missao: "1º", encerrada: true }, { pessoa_id: "b", status: "RECUSOU", missao: "2º", encerrada: false }]);
  assert.deepEqual(r.map((x) => [x.nome, x.chamado]), [["Beto", true], ["Caio", false]]);
});

test("encerrar é só do administrador; excluir apaga a edição e devolve a pessoa à fila", async () => {
  const [{ id: e }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero) values (${A}, 'senior', 17) returning id`;
  const [{ id: ficha }] = await dono`select id from app.pre_ficha where acampamento_id = ${A} and nome_completo = 'Ana Fila'`;
  await como(secretaria, (tx) => incluir(tx, A, e, ficha));
  const [{ id: setor }] = await dono`select id from app.setor where acampamento_id = ${A} limit 1`;
  const [{ id: pessoa }] = await dono`insert into app.pessoa (acampamento_id, nome) values (${A}, 'Servo do 17') returning id`;
  await dono`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id) values (${A}, ${e}, ${pessoa}, ${setor})`;
  await assert.rejects(como(secretaria, (tx) => encerrar(tx, A, e)), /Só o administrador/);
  assert.equal(await como(admin, (tx) => encerrar(tx, A, e)), true);
  await assert.rejects(como(secretaria, (tx) => tx`select app.edicao_excluir(${e})`), /Só o administrador/);
  assert.equal((await como(admin, (tx) => tx`select app.edicao_excluir(${e}) as ok`))[0].ok, true);
  assert.equal((await dono`select count(*)::int as n from app.servo where edicao_id = ${e}`)[0].n, 0);
  assert.equal((await dono`select status from app.pre_ficha where id = ${ficha}`)[0].status, "confirmado");
  assert.equal((await dono`select count(*)::int as n from app.pessoa where id = ${pessoa}`)[0].n, 1);
});

test("desfazer avisa se a ficha já foi usada e apaga quando mandado", async () => {
  const desfazer = (forcar) => como(admin, (tx) => tx`select app.importacao_desfazer(${lote}, ${forcar}) as n`);
  assert.equal((await desfazer(false))[0].n, 1); // a ficha da Ana ganhou histórico de edição
  assert.equal((await desfazer(true))[0].n, -1);
  assert.equal((await dono`select count(*)::int as n from app.pre_ficha where acampamento_id = ${A}`)[0].n, 0);
  assert.equal((await dono`select count(*)::int as n from app.edicao where acampamento_id = ${A}`)[0].n, 0);
});
