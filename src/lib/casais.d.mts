import type { TransactionSql } from "postgres";
export const CERTIDAO_MAX: number;
export function tipoCertidao(b: Buffer): string | null;
export function conferirCasal(tx: TransactionSql, p: { cpf: string; conjugeCpf: string }): Promise<{ erros: Record<string, string>; falhaConjuge?: boolean }>;
export function vincularPorCpf(tx: TransactionSql, id: string | number, conjugeCpf: string): Promise<boolean>;
export function vincular(tx: TransactionSql, a: string | number, b: string | number): Promise<void>;
