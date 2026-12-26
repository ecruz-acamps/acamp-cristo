export const MODELO_PADRAO: string;
export const FERRAMENTAS: { type: string; name: string; description: string; parameters: any }[];
export type Resposta = { titulo: string; linhas: string[] };
export function mascarar(pergunta: string, nomes: Set<string>, liberadas?: string[]): { texto: string; mapa: Record<string, string> };
export function escolher(texto: string, env?: Record<string, string | undefined>, buscar?: typeof fetch): Promise<{ nome: string; args: any }>;
export function consultar(tx: any, permissoes: string[], nome: string, args: any, mapa?: Record<string, string>): Promise<Resposta>;
export function vocabulario(tx: any): Promise<{ nomes: Set<string>; rotulos: string[] }>;
