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
export const PERMISSOES = [
  ["prefichas.ver", "Ver todas as pré-fichas"], ["prefichas.editar", "Editar pré-fichas, edições e tribos"],
  ["prefichas.nucleo", "Ver e acompanhar as pré-fichas da própria área"], ["nucleos.ver", "Ver núcleos"], ["nucleos.editar", "Editar núcleos"],
  ["quadrante.ver", "Ver o quadrante e as pessoas"], ["quadrante.editar", "Editar o quadrante e as pessoas"],
  ["quadrante.setor", "Coordenador: só o próprio setor"], ["estatuto.ver", "Ver o estatuto"],
  ["usuarios.gerenciar", "Gerenciar usuários e perfis"], ["configuracao.gerenciar", "Alterar configurações"],
];
