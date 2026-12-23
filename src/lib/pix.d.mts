export type Pix = { codigo: string; chave: string; favorecido: string; cidade: string; valor: number | null };
export function crc16(texto: string): string;
export function lerPix(bruto: string | null | undefined): { ok: true; pix: Pix } | { ok: false; erro: string };
export function chaveLegivel(chave: string): string;
export function favorecidoLegivel(nome: string): string;
