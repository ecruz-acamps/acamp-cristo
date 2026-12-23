export type Pergunta = { id: string; titulo: string; tipo: string; obrigatoria: boolean; opcoes: string[]; permiteOutra: boolean };
export const TIPOS: Record<string, string>;
export const OUTRA: string;
export function validar(perguntas: Pergunta[], todos: (k: string) => unknown[]): { nome: string; cpf: string; dados: Record<string, unknown>; erros: Record<string, string> };
