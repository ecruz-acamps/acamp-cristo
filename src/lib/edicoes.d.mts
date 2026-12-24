import type { TransactionSql } from "postgres";
export function incluir(tx: TransactionSql, a: string, edicaoId: string, fichaId: string): Promise<boolean>;
export function retirar(tx: TransactionSql, a: string, edicaoId: string, fichaId: string): Promise<boolean>;
export function definirTribo(tx: TransactionSql, edicaoId: string, fichaId: string, triboId: string | null): Promise<boolean>;
export function encerrar(tx: TransactionSql, a: string, edicaoId: string): Promise<boolean>;
export function reabrir(tx: TransactionSql, a: string, edicaoId: string): Promise<boolean>;
export function registrarQuemFez(tx: any, acampamentoId: string, edicaoId: string, fichaId: string, triboId: string | null): Promise<boolean>;
export function desfazerQuemFez(tx: any, acampamentoId: string, edicaoId: string, fichaId: string): Promise<boolean>;
