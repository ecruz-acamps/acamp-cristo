export const CARTAO_PADRAO: string;
export function conferirModeloCartao(texto: string): boolean;
export function mensagemCartao(modelo: string | null | undefined, valores: Record<string, string | number>): string;
