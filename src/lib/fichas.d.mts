import type { TransactionSql } from "postgres";
export function ler(e: Record<string, unknown>): unknown;
export function gravar(tx: TransactionSql, a: string, edicaoId: string, fichaId: string | null, entrada: Record<string, unknown>): Promise<string>;
export function desistir(tx: TransactionSql, a: string, edicaoId: string, fichaId: string, motivo: string): Promise<boolean>;
