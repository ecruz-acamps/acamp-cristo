// Nomes legíveis para as ações registradas. A chave é o prefixo antes do ponto.
export const AREAS = { cerco: "Cerco de Jericó", comprovante: "Comprovantes", pagamento: "Pagamentos", whatsapp: "WhatsApp", certidao: "Certidão", config: "Configurações", edicao: "Edições", evangelizacao: "Evangelização",
  ficha: "Fichas", ficha_online: "Fichas online", inscricao: "Inscrição de servos", nucleo: "Núcleos", perfil: "Perfis", preficha: "Pré-fichas", servo: "Quadrante",
  sistema: "Sistema", plataforma: "Plataforma", tribos: "Tribos", usuarios: "Usuários" };
// ações cujo nome interno não se lê bem em português
const TEXTOS = { foto: "foto enviada", foto_removida: "foto removida", impressao: "impressão", missoes: "missões liberadas", novoperfil: "novo perfil", novosetor: "novo setor", config: "configuração", forma: "forma de pagamento",
  formacao1: "1ª formação", formacao_pagamento: "pagamento da formação", resposta: "resposta do convite", "anexo.ver": "ver anexo",
  "anexo.enviar": "enviar anexo", "anexo.remover": "remover anexo", atualizar: "atualização pela tela", concedido: "acesso concedido" };
export const nomeAcao = (acao) => {
  const [area, ...resto] = String(acao).split(".");
  const r = resto.join(".");
  return `${AREAS[area] ?? area}: ${TEXTOS[r] ?? r.replaceAll("_", " ").replaceAll(".", " ")}`;
};
