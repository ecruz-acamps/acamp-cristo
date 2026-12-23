export type Modalidade = { valor: string; rotulo: string; regra: string; idade_min: number; idade_max: number };
export const CAMPOS: [string, string, string | [string, string][], boolean?][];
export const STATUS: Record<string, string>;
export const RECUSAS_PARA_FIM: number;
export function digitos(v?: string): string;
export function idadeEm(nascimento: string, hoje?: Date): number | null;
export function compativel(mod: Modalidade, idade: number, estadoCivil: string): boolean;
export function validar(entrada: Record<string, unknown>, modalidades: Modalidade[], qtdTermos: number): { valores: Record<string, string>; erros: Record<string, string> };
