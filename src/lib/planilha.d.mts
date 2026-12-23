export type Folha = { nome: string; titulo: string; colunas: [string, number][]; linhas: unknown[][]; cor?: string };
export function nomeFolha(base: string, usados: Set<string>): string;
export function planilha(folhas: Folha[]): Promise<Uint8Array<ArrayBuffer>>;
export function baixar(bytes: Uint8Array<ArrayBuffer>, nome: string): Response;
