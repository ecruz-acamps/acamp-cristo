import type { TransactionSql } from "postgres";
export function agir(tx: TransactionSql, a: { acampamentoId: string; id: string; acao: string; status: string; texto: string }): Promise<boolean>;
