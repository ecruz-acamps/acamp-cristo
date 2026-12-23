// Uso: npm run plataforma -- <email> [--remover]   (quem pode criar acampamentos)
import postgres from "postgres";

const [email, opcao] = process.argv.slice(2);
if (!email) { console.error("Uso: npm run plataforma -- email [--remover]"); process.exit(1); }
const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1 });
const linhas = await sql`update app.conta set plataforma = ${opcao !== "--remover"} where email = ${email.toLowerCase()} returning email`;
await sql.end();
if (!linhas.length) { console.error(`Não há conta com o e-mail ${email}.`); process.exit(1); }
console.log(`${linhas[0].email}: ${opcao === "--remover" ? "não administra mais a plataforma" : "administra a plataforma"}.`);
