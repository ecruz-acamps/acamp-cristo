export type EstadoHa = {
  atualizadoEm: string; papel: "ativo" | "reserva" | null; papelOutro: string | null;
  esteNome: string | null; outroNome: string | null; outroIp: string | null; chavePublica: string | null;
  versao: string; versaoOutro: string | null; replicaOk: boolean | null;
  testemunha: { votosNoAr: number; votosTotal: number; armada: boolean } | null;
};
export function montarPedido(acao: string, campos?: Record<string, unknown>): { texto?: string; erro?: string };
export function lerResultado(texto: string): { ok: boolean; mensagem: string } | null;
export function lerEstado(texto: string): EstadoHa | null;
