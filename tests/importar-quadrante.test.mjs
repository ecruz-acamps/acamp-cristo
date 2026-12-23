import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const s = "q" + Date.now().toString(36);
const arquivo = join(tmpdir(), s + ".db");
after(async () => { await dono.end(); rmSync(arquivo, { force: true }); });

// só as colunas que o importador lê
const origem = new DatabaseSync(arquivo);
origem.exec(`
  create table Pessoa (id integer primary key, nome, cpf, celular, endereco, bairro, cidade, paroquia, sexo, camiseta, email, aniversario, bloqueadaEm, bloqueioMotivo);
  create table Missao (id integer primary key, nome, tipo, ano, encerradaEm, valorInterna, valorExterna, cercoMaxPorHorario, dataInicio, dataFim);
  create table Servo (id integer primary key, missaoId, pessoaId, setor, funcao, camiseta, status, confirmado, formacao1, formacao2, formacao3,
    motivoFalta, motivoFalta1, motivoFalta2, motivoFalta3, pagamentoForma, pagamentoValor, pago, observacoes, cercoHorario, motivoDesistiu, motivoRecusou);
  create table Tribo (id integer primary key, missaoId, nome, cor);
  create table TriboLider (id integer primary key, triboId, servoId);
  insert into Pessoa (id, nome, celular, sexo, camiseta, bloqueadaEm) values (1,'Lia Líder','(48) 99999-0001','F','M',null), (2,'Beto Bloqueado',null,'M',null,1700000000000);
  insert into Missao values (1,'23º Sênior','SENIOR',23,1700000000000,150,70,10,null,null), (2,'24º Sênior','SENIOR',24,null,160,80,15,'2026-12-26','2026-12-30');
  insert into Servo (id, missaoId, pessoaId, setor, funcao, status, confirmado, formacao1, formacao2, motivoFalta2, pagamentoForma, pago, cercoHorario) values
    (1,1,2,'COZINHA','INTEGRANTE','ATIVO',1,'SIM',null,null,'PIX',1,null),
    (2,2,1,'LÍDERES','COORDENADOR','ATIVO',1,'SIM','Não','viagem','DINHEIRO',1,'03:00 - 04:00');
  insert into Tribo values (1,2,'TRIBO VERMELHA',null);
  insert into TriboLider values (1,1,2);
`);
origem.close();

const importar = (...extra) => execFileSync("node", ["scripts/importar-quadrante.mjs", s, arquivo, ...extra], { encoding: "utf8" });
const contar = async (id) => (await dono`select (select count(*) from app.servo where acampamento_id = ${id})::int as servos,
  (select count(*) from app.pessoa where acampamento_id = ${id})::int as pessoas`)[0];

test("importa, simula sem gravar e pode repetir", async () => {
  const [{ id }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'q') returning id`;
  assert.match(importar("--simular"), /SIMULAÇÃO/);
  assert.deepEqual(await contar(id), { servos: 0, pessoas: 0 });
  assert.match(importar(), /servos: 2/);
  assert.match(importar(), /servos: 0/);
  assert.deepEqual(await contar(id), { servos: 2, pessoas: 2 });

  const [lia] = await dono`select v.formacao1, v.formacao2, v.motivo_falta2, v.cerco_hora, g.pago, g.forma, t.nome as tribo, e.encerrada_em, e.numero
    from app.servo v join app.pessoa p on p.id = v.pessoa_id join app.edicao e on e.id = v.edicao_id
    join app.servo_pagamento g on g.servo_id = v.id join app.tribo_lider l on l.servo_id = v.id join app.tribo t on t.id = l.tribo_id
    where p.acampamento_id = ${id} and p.nome = 'Lia Líder'`;
  assert.deepEqual({ ...lia }, { formacao1: true, formacao2: false, motivo_falta2: "viagem", cerco_hora: 3, pago: true, forma: "DINHEIRO", tribo: "Vermelho", encerrada_em: null, numero: 24 });
  const [velha] = await dono`select encerrada_em, valor_interna from app.edicao where acampamento_id = ${id} and numero = 23`;
  assert.ok(velha.encerrada_em);
  assert.equal(velha.valor_interna, "150.00");
});
