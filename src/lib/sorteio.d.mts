export type Pessoa = { id: string; sexo: string | null; idade: number; tribo: string | null };
export function sortear(
  dados: { pessoas: Pessoa[]; tribos: string[]; separados?: [string, string][]; vetadas?: Record<string, string[]> },
  rng?: () => number,
): { alocacoes: Record<string, string>; pendentes: string[] };
