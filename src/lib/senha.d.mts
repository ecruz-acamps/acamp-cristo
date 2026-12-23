export function gerarHash(senha: string): Promise<string>;
export function conferirSenha(senha: string, guardado: string): Promise<boolean>;
