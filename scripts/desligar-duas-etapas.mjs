// Para o responsável pelo servidor, quando a pessoa perdeu o celular e os códigos de reserva.
//   DATABASE_ADMIN_URL=... npm run desligar-duas-etapas -- email@exemplo.com
import postgres from "postgres";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email) {
  console.error("Uso: npm run desligar-duas-etapas -- email");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_ADMIN_URL, { max: 1 });
const feito = await sql.begin(async (tx) => {
  const [c] = await tx`update app.conta set totp_segredo = null, totp_pendente = null, totp_ultimo = null, totp_reserva = '{}' where email = ${email} returning id`;
  if (c) {
    await tx`delete from app.sessao where conta_id = ${c.id}`;
    await tx`delete from app.tentativa_login where email = ${email}`;
  }
  return !!c;
});
await sql.end();
console.log(feito ? "Duas etapas desligada para essa conta." : "Não há conta com esse e-mail.");
process.exit(feito ? 0 : 1);
