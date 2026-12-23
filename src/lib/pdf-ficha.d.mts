export function textoPdf(s: string): string;
export function quebrarLinhas(texto: string, largura: number, medir: (s: string) => number): string[];
export function gerarPdfFicha(f: {
  acampamento: string; edicao: string; numero: number; nucleo: string | null; dados: Record<string, any>; termos: string[] | null;
  selfie: Uint8Array | null; logo: Uint8Array | null; enviadaEm: Date | null; aprovadaEm: Date | null; aprovadaPor: string | null;
}): Promise<Uint8Array>;
