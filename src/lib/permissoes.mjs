export const MODULOS = [
  { chave: "prefichas", nome: "Pré-fichas" },
  { chave: "nucleos", nome: "Núcleos" },
  { chave: "quadrante", nome: "Quadrante" },
  { chave: "estatuto", nome: "Estatuto" },
];
export const pode = (minhas, exigida) => minhas.includes("*") || minhas.includes(exigida);
/** Ninguém concede um perfil com permissões que não possui. */
export const podeConceder = (minhas, doPerfil) => doPerfil.every((p) => pode(minhas, p));
