export function gerarSegredo(): string;
export function codigo(segredo: string, passo: number): string;
export function conferirCodigo(segredo: string, digitado: string, agora?: number): number | null;
export function gerarReservas(): string[];
export function resumoReserva(c: string): string;
export function endereco(email: string, segredo: string): string;
