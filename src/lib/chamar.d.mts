import type { TransactionSql } from "postgres";
export function chamarEvangelizacao(tx: TransactionSql, a: string, origem: string, destino: string):
  Promise<{ total: number; adicionados: number; jaEstavam: number; barrados: string[] } | null>;
