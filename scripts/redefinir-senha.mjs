// Para o responsável pelo servidor, quando ninguém consegue redefinir pela tela.
//   NOVA_SENHA=... DATABASE_ADMIN_URL=... npm run redefinir-senha -- email@exemplo.com
import postgres from "postgres";
import { gerarHash } from "../src/lib/senha.mjs";

const email = (process.argv[2] ?? "").trim().toLowerCase();
const senha = process.env.NOVA_SENHA ?? "";
if (!email || senha.length < 10) {
  console.error("Uso: NOVA_SENHA=<mín. 10> npm run redefinir-senha -- email");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1 });
const hash = await gerarHash(senha);
const feito = await sql.begin(async (tx) => {
  const [c] = await tx`update app.conta set senha_hash = ${hash}, trocar_senha = true where email = ${email} returning id`;
  if (c) {
    await tx`delete from app.sessao where conta_id = ${c.id}`;
    await tx`delete from app.tentativa_login where email = ${email}`;
  }
  return !!c;
});
await sql.end();
console.log(feito ? "Senha redefinida. A pessoa deve trocá-la ao entrar." : "Não há conta com esse e-mail.");
process.exit(feito ? 0 : 1);
