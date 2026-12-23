import postgres from "postgres";

const global_ = globalThis as unknown as { sql?: postgres.Sql };
export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não definida");
  return (global_.sql ??= postgres(process.env.DATABASE_URL, { max: 10 }));
}

/** Toda consulta de dados do acampamento passa por aqui: fixa o contexto do RLS só nesta transação. */
export async function noContexto<T>(contaId: string, acampamentoId: string, fn: (tx: postgres.TransactionSql) => Promise<T>) {
  return db().begin(async (tx) => {
    await tx`select set_config('app.conta_id', ${contaId}, true), set_config('app.acampamento_id', ${acampamentoId}, true)`;
    return fn(tx);
  }) as Promise<T>;
}
