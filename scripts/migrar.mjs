// Aplica db/*.sql em ordem (como dono do banco) e libera o login da aplicação.
import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

const { DATABASE_ADMIN_URL, APP_DB_PASSWORD } = process.env;
if (!DATABASE_ADMIN_URL || !APP_DB_PASSWORD) throw new Error("Defina DATABASE_ADMIN_URL e APP_DB_PASSWORD");

const sql = postgres(DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
await sql`select pg_advisory_lock(727001)`;
await sql`create table if not exists public.migracao (arquivo text primary key, em timestamptz default now())`;
const dir = new URL("../db/", import.meta.url);
for (const f of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  if ((await sql`select 1 from public.migracao where arquivo = ${f}`).length) continue;
  const texto = await readFile(new URL(f, dir), "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(texto);
    await tx`insert into public.migracao (arquivo) values (${f})`;
  });
  console.log("aplicada:", f);
}
const [{ q }] = await sql`select format('alter role acamp_app login password %L', ${APP_DB_PASSWORD}::text) as q`;
await sql.unsafe(q);
await sql.end();
