export function endpointValido(endpoint: unknown): boolean;
export function chavesValidas(p256dh: string, auth: string): boolean;
export function chavesPush(sql: any): Promise<{ publica: string; privada: string }>;
export function avisarFicha(sql: any, ficha: string | number, enviar?: any): Promise<number>;
