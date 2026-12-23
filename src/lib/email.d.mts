export function urlPublica(): string | null;
export function emailLigado(): boolean;
export function enviarEmail(m: { para: string; assunto: string; texto: string }): Promise<void>;
