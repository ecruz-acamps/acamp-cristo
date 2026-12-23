export const SETOR_MISSAO: string;
export const FUNCOES: string[];
export function rotulo(f: string): string;
export type Linha = { pessoaId: string; nome: string; total: number; porFuncao: Record<string, number>; vezes: { missao: string; setor: string; funcao: string }[] };
export function montar(partes: any[], f?: Record<string, string | undefined>): { missao: Linha[]; setores: Linha[] };
