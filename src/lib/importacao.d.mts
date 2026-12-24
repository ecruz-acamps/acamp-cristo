export const COLUNAS_OBRIGATORIAS: string[];
export const COLUNAS: string[];
export type Registro = { numero: number; valores: Record<string, string> };
export type Pendencia = { tipo: "fora" | "ignorada" | "conferir"; linha: number; nome: string; motivo: string };
export function lerPlanilha(buffer: Buffer): Registro[];
export function conferir(tx: any, registros: Registro[], hoje?: Date): Promise<{ fichas: any[]; pendencias: Pendencia[]; resumo: Record<string, number> }>;
export function modeloCsv(): string;
