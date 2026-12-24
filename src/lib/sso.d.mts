export type Provedor = { id: string; nome: string; clienteId: string; segredo: string; dominio?: string; locatario?: string; autorizar: string; token: string; emissor: string };
export function provedores(env?: Record<string, string | undefined>): Provedor[];
export function enderecoRetorno(id: string, env?: Record<string, string | undefined>): string | null;
export function exigeExterno(email: string, administra: boolean, env?: Record<string, string | undefined>): boolean;
export function iniciar(p: Provedor, retorno: string): { url: string; guardar: { estado: string; nonce: string; verificador: string } };
export function conferir(p: Provedor, claims: any, nonce: string, agora?: number): { sujeito: string; email: string };
export function concluir(p: Provedor, dados: { codigo: string; retorno: string; verificador: string; nonce: string }, buscar?: typeof fetch): Promise<{ sujeito: string; email: string }>;
