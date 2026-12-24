export type Resultado = {
  ficha: string; nome: string; cpf: string | null; telefone: string | null; cidade: string | null; edicao: string; numero: number;
  encerrada: boolean; nucleo: string | null; tribo: string | null;
  pessoa: { id: string; nome: string; celular: string | null; bloqueada_em: Date | null; geladeira: string | null } | null;
  recusou: string[]; desistiu: string[]; servindo: string[]; chamado: boolean;
};
export function nuncaServiram(campistas: any[], pessoas: any[], servicos: any[]): Resultado[];
