export type EnderecoCep = {
    endereco: string;
    bairro: string;
    cidade: string;
};
export declare function cepDeTexto(texto: string): string | null;
export declare function formatarCep(texto: string): string;
export type SituacaoCep = {
    tipo: "incompleto";
    texto: string;
} | {
    tipo: "completo";
    texto: string;
    cep: string;
} | {
    tipo: "excesso";
    texto: string;
    digitos: number;
};
export declare function situacaoCep(texto: string): SituacaoCep;
export declare function interpretarViaCep(resposta: unknown): EnderecoCep | null;
export declare function interpretarBrasilApi(resposta: unknown): EnderecoCep | null;
export type ResultadoCep = {
    tipo: "encontrado";
    dados: EnderecoCep;
    fonte: string;
} | {
    tipo: "nao-encontrado";
} | {
    tipo: "falhou";
};
export declare function buscarCepServicos(cep: string, f?: typeof fetch): Promise<ResultadoCep>;
