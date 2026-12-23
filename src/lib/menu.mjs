import { pode } from "./permissoes.mjs";

// Itens do menu que as permissões alcançam; cada página continua conferindo o acesso.
export function itensDoMenu(permissoes) {
  const tem = (...p) => p.some((x) => pode(permissoes, x));
  return [
    ["prefichas", "Pré-fichas", tem("prefichas.ver", "prefichas.nucleo")],
    ["edicoes", "Edições e tribos", tem("prefichas.ver")],
    ["fichas-online", "Fichas online", tem("prefichas.editar", "prefichas.nucleo")],
    ["comprovantes", "Comprovantes", tem("prefichas.editar", "prefichas.nucleo")],
    ["nucleos", "Núcleos", tem("nucleos.editar")],
    ["servos", "Quadrante", tem("quadrante.ver", "quadrante.editar", "quadrante.setor")],
    ["pessoas", "Pessoas", tem("quadrante.ver", "quadrante.editar")],
    ["relatorios", "Relatórios", tem("quadrante.ver", "quadrante.editar")],
    ["configuracoes", "Configurações", tem("configuracao.gerenciar")],
    ["usuarios", "Usuários", tem("usuarios.gerenciar")],
    ["auditoria", "Auditoria", tem("*")],
  ].filter((i) => i[2]).map(([rota, texto]) => [rota, texto]);
}
