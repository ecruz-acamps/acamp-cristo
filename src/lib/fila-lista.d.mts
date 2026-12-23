export type LinhaFila = {
  id: string; posicao: number | null; nome: string; telefone: string; email: string | null; cidade: string; uf: string; bairro: string | null;
  sexo: string | null; cpf: string | null; status: string; preferencia: string | null; recusas: number; modalidade: string; rotulo: string; idade: number; desde: string;
};
export function carregarFila(tx: any): Promise<LinhaFila[]>;
export function filtrarFila(linhas: LinhaFila[], filtro: Record<string, string | undefined>): LinhaFila[];
export function repetidas(linhas: LinhaFila[]): Set<string>;
export function celula(v: unknown): string;
