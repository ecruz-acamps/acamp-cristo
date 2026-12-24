export type Pessoa = { id: string; sexo: string | null; idade: number; peso?: number | null; altura?: number | null; tribo: string | null; nucleo?: string | null };
export const NUCLEO_PEQUENO_ATE: number;
export function nucleosPequenos(pessoas: { nucleo?: string | null }[]): Map<string, number>;
export function sortear(
  dados: { pessoas: Pessoa[]; tribos: string[]; separados?: [string, string][]; vetadas?: Record<string, string[]> },
  rng?: () => number,
): { alocacoes: Record<string, string>; pendentes: string[] };
