export const CARTAO_PADRAO = [
  "Paz e bem! 🙏", "",
  "Aqui é do *{acampamento}*. Esta é a sua ficha de inscrição online do *{missao}*:", "",
  "Nº da ficha: *{numero}*", "Contra-senha: *{contra_senha}*", "",
  "Preencha em: {link}", "",
  "Entre com o número e a contra-senha. Tenha à mão o seu CPF e o telefone de um responsável; a ficha também pede uma selfie.",
].join("\n");
export const conferirModeloCartao = (texto) =>
  ["{numero}", "{contra_senha}", "{link}"].every((c) => texto.includes(c)) && texto.length <= 3000;
export const mensagemCartao = (modelo, valores) =>
  (modelo?.trim() ? modelo : CARTAO_PADRAO).replace(/\{([a-z_]+)\}/g, (todo, c) => (c in valores ? String(valores[c]) : todo));
