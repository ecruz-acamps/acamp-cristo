export const FORMAS: string[];
export type Servo = { setor: string; funcao: string; forma?: string | null; valor?: string | number | null; pago?: boolean | null };
export type Valores = { valor_interna: string | number; valor_externa: string | number };
export function valorServo(s: Servo, edicao: Valores): number;
export function resumo(servos: Servo[], edicao: Valores): {
  esperado: number; arrecadado: number; pagaram: number; devem: number; semForma: number; porForma: Record<string, number>;
};
