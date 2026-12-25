export const CHAVES: string[];
export const SEGREDOS: string[];
export function cifrar(texto: string, env?: Record<string, string | undefined>): string;
export function decifrar(guardado: string, env?: Record<string, string | undefined>): string | null;
export function doEnv(): Record<string, string>;
export function aplicar(linhas: { chave: string; valor: string }[], env?: Record<string, string | undefined>, base?: Record<string, string>): void;
export function carregarConfig(sql: any): Promise<void>;
