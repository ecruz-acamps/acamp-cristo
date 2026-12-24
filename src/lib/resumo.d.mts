export type Grupo = { nome: string; total: number; [modalidade: string]: any };
export function resumirPorCidade(linhas: Record<string, any>[]): { total: Record<string, number>; cidades: (Grupo & { bairros: Grupo[] })[] };
