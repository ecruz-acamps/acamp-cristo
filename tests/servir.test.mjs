import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { validar } from "../src/lib/servir.mjs";

const dono = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const app = postgres(process.env.DATABASE_URL, { max: 1 });
const s = "v" + Date.now().toString(36);
let camp, ed;
before(async () => {
  [{ id: camp }] = await dono`insert into app.acampamento (slug, nome) values (${s}, 'v') returning id`;
  [{ id: ed }] = await dono`insert into app.edicao (acampamento_id, modalidade, numero, servir_codigo, servir_aberto) values (${camp}, 'juvenil', 1, ${s}, true) returning id`;
});
after(async () => { await dono.end(); await app.end(); });

test("valida campos fixos e perguntas", async () => {
  const [{ info }] = await app`select app.servir_publico(${s}, ${s}) as info`;
  assert.equal(info.perguntas.length, 6);
  const vazio = validar(info.perguntas, () => []);
  assert.ok(vazio.erros.nome && vazio.erros.cpf && vazio.erros.lgpd && vazio.erros[`p_${info.perguntas[0].id}`]);
});
test("reenvio não duplica e neocampista de edição aberta é recusado", async () => {
  const enviar = async (nome, cpf) => (await app`select app.servir_enviar(${s}, ${s}, ${nome}, ${cpf}, '{}') as r`)[0].r;
  assert.equal(await enviar("Ana Serva", "52998224725"), "ok");
  assert.equal(await enviar("Ana B Serva", "52998224725"), "ok");
  assert.equal((await dono`select * from app.candidato where edicao_id = ${ed}`).length, 1);
  assert.equal((await app`select * from app.candidato`).length, 0);
  const [f] = await dono`insert into app.pre_ficha (acampamento_id, modalidade, nome_completo, data_nascimento, telefone, cidade, uf, dados, termos_aceitos)
    values (${camp}, 'juvenil', 'Novo Campista', '2000-01-01', '48999990000', 'X', 'SC', '{}', '[]') returning id`;
  await dono`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id) values (${camp}, ${ed}, ${f.id})`;
  assert.equal(await enviar("novo campista", "11144477735"), "pos:1º Juvenil");
});
