export const MODULOS = [
  { chave: "prefichas", nome: "Pré-fichas" },
  { chave: "nucleos", nome: "Núcleos" },
  { chave: "quadrante", nome: "Quadrante" },
  { chave: "estatuto", nome: "Estatuto" },
];
export const pode = (minhas, exigida) => minhas.includes("*") || minhas.includes(exigida);
/** Acesso geral edita com prefichas.editar; responsável de núcleo age só na própria área (o banco restringe). */
export const podeAgirNaFila = (minhas) => pode(minhas, "prefichas.editar") || (pode(minhas, "prefichas.nucleo") && !pode(minhas, "prefichas.ver"));
/** Ninguém concede um perfil com permissões que não possui. */
export const podeConceder = (minhas, doPerfil) => doPerfil.every((p) => pode(minhas, p));
