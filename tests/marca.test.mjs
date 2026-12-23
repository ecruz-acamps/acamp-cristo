import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { conferirCores, PADRAO, png } from "../src/lib/marca.mjs";
import { CARTAO_PADRAO, conferirModeloCartao, mensagemCartao } from "../src/lib/cartao.mjs";
import { moverMissao } from "../src/lib/missoes.mjs";

test("cores legíveis e só PNG", () => {
  assert.equal(conferirCores(PADRAO.principal, PADRAO.destaque), null);
  assert.ok(conferirCores("#ffee88", "#000000"));
  assert.ok(conferirCores("#24405e", "#25415f"));
  assert.ok(conferirCores("red;}body{", "#000000"));
  assert.equal(png(Buffer.from("<svg></svg>")), false);
});

test("mensagem do cartão troca os campos e exige nº, senha e link", () => {
  const t = mensagemCartao(null, { acampamento: "A", missao: "1º FAC", numero: 7, contra_senha: "AB", link: "https://x" });
  assert.ok(t.includes("*7*") && t.includes("https://x") && !t.includes("{"));
  assert.equal(conferirModeloCartao(CARTAO_PADRAO), true);
  assert.equal(conferirModeloCartao("Oi {numero}"), false);
});

test("mover missão grava a ordem", async () => {
  const admin = postgres(process.env.DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
  const desfazer = new Error("desfazer");
  await assert.rejects(admin.begin(async (tx) => {
    const [a] = await tx`insert into app.acampamento (slug, nome) values (${"ord-" + process.pid}, 'O') returning id`;
    const [m] = await tx`select valor from app.modalidade where acampamento_id = ${a.id} order by ordem limit 1`;
    const ids = [];
    for (const n of [1, 2]) ids.push((await tx`insert into app.edicao (acampamento_id, modalidade, numero) values (${a.id}, ${m.valor}, ${n}) returning id`)[0].id);
    const lista = async () => (await tx`select id from app.edicao where acampamento_id = ${a.id} order by ordem nulls first, numero desc`).map((e) => e.id);
    const antes = await lista();
    assert.equal(await moverMissao(tx, ids[1], 1), true); // conectado como dono: move entre todas as missões
    assert.ok((await tx`select ordem from app.edicao where id = ${ids[1]}`)[0].ordem > 0);
    assert.equal((await lista()).length, antes.length);
    throw desfazer;
  }), desfazer);
  await admin.end();
});
