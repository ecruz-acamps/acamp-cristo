export type MapaApelidos = Map<string, number>;
export type Vizinhanca = Set<string>;
export declare function normalizarCidade(texto: string): string;
export declare function resolverCidade(texto: string | null | undefined, mapa: MapaApelidos): number | null;
export declare function chaveVizinha(a: number, b: number): string;
export declare function saoVizinhas(v: Vizinhanca, a: number | null, b: number | null): boolean;
export type ServoEv = {
    id: number;
    cidadeId: number | null;
    temCarro: boolean;
};
export type TipoAvisoEquipe = "SEM_CARRO" | "TAMANHO" | "CIDADE_DESCONHECIDA" | "NAO_VIZINHAS";
export declare function validarEquipe(membros: ServoEv[], viz: Vizinhanca): TipoAvisoEquipe[];
export declare function formarEquipes(servos: ServoEv[], viz: Vizinhanca, rng?: () => number): {
    equipes: number[][];
};
export type EquipeSorteio = {
    id: number;
    cidades: (number | null)[];
    carros?: number;
};
export type CasaSorteio = {
    id: number;
    cidadeId: number | null;
    bairro: string | null;
    fixadaEm: number | null;
};
export type StatusCasa = "OK" | "IMPEDIDA" | "CIDADE_DESCONHECIDA";
export type ResultadoSorteio = {
    alocacao: Map<number, number>;
    pendencias: {
        casaId: number;
        motivo: "SEM_CIDADE" | "SEM_EQUIPE_PERMITIDA";
    }[];
    equipesAcimaDoLimite: number[];
};
export declare function calcularCotas(carros: number[], total: number): number[];
export declare function limitesPorCarros(carros: number[], total: number): number[];
export declare function validarCasa(equipe: EquipeSorteio, casaCidadeId: number | null): StatusCasa;
export declare function sortearCasas(equipes: EquipeSorteio[], casas: CasaSorteio[], viz: Vizinhanca, rng?: () => number): ResultadoSorteio;
