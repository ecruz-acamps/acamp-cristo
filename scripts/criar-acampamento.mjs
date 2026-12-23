// Uso: ADMIN_SENHA=... npm run criar-acampamento -- <slug> "<nome>" <email-admin> "<nome-admin>"
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { gerarHash } from "../src/lib/senha.mjs";

const [slug, nome, email, nomeAdmin] = process.argv.slice(2);
const senha = process.env.ADMIN_SENHA ?? "";
if (!nomeAdmin || senha.length < 10) {
  console.error('Uso: ADMIN_SENHA=<mín. 10> npm run criar-acampamento -- slug "Nome" email "Nome do admin"');
  process.exit(1);
}
const perfis = JSON.parse(await readFile(new URL("../src/lib/perfis.json", import.meta.url), "utf8"));
const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1 });
await sql.begin(async (tx) => {
  const [a] = await tx`insert into app.acampamento (slug, nome) values (${slug}, ${nome}) returning id`;
  const [{ id: conta }] = await tx`select app.conta_obter_ou_criar(${email.toLowerCase()}, ${await gerarHash(senha)}) as id`;
  const [p] = await tx`insert into app.pessoa (acampamento_id, conta_id, nome) values (${a.id}, ${conta}, ${nomeAdmin}) returning id`;
  for (const [n, permissoes] of Object.entries(perfis)) {
    const [perfil] = await tx`insert into app.perfil (acampamento_id, nome, permissoes) values (${a.id}, ${n}, ${permissoes}) returning id`;
    if (n === "Administrador") await tx`insert into app.pessoa_perfil values (${a.id}, ${p.id}, ${perfil.id})`;
  }
  // o primeiro administrador criado no servidor passa a administrar a plataforma
  await tx`update app.conta set plataforma = true where id = ${conta} and not exists (select 1 from app.conta where plataforma)`;
});
await sql.end();
console.log(`Acampamento "${nome}" criado em /${slug}`);
