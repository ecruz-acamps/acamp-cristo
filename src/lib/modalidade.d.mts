import type { TransactionSql } from "postgres";
export function cabemPara<T extends { regra: string; sexo?: string | null }>(modalidades: T[], f: Record<string, any>): T[];
export function paraRevisar(tx: TransactionSql): Promise<Record<string, any>[]>;
export function revisarModalidade(tx: TransactionSql, a: string, id: string, nova: string): Promise<string | null>;
