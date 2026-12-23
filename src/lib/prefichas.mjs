// Regras portadas do app de pré-fichas (shared/validacao.js e util.js).
export const ESTADOS_CIVIS = [["solteiro","Solteiro(a)"],["casado","Casado(a)"],["uniao_estavel","União estável"],["divorciado","Divorciado(a)"],["viuvo","Viúvo(a)"]];
export const SEXOS = [["masculino","Masculino"],["feminino","Feminino"]];
export const STATUS = { aguardando: "Aguardando", em_contato: "Em contato", confirmado: "Confirmado", desistiu: "Desistiu", participou: "Já participou", retirado: "Retirado da fila" };

export const digitos = (v = "") => String(v).replace(/\D/g, "");

export function idadeEm(nascimento, hoje = new Date()) {
  const [a, m, d] = String(nascimento).split("-").map(Number);
  if (!a || !m || !d) return null;
  let idade = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade--;
  return idade;
}

export function compativel(mod, idade, estadoCivil) {
  const casado = estadoCivil === "casado" || estadoCivil === "uniao_estavel";
  if (mod.regra === "casais") return false; // ainda sem verificação do cônjuge
  if (mod.regra === "senior") return idade >= mod.idade_min || (casado && idade >= 18);
  return idade >= mod.idade_min && idade <= mod.idade_max;
}

// [campo, rótulo, tipo, obrigatório]
export const CAMPOS = [
  ["nome_completo","Nome completo","text",true], ["data_nascimento","Data de nascimento","date",true],
  ["estado_civil","Estado civil",ESTADOS_CIVIS,true], ["sexo","Sexo",SEXOS,true],
  ["modalidade","Modalidade","modalidade",true], ["telefone","Telefone com DDD","tel",true], ["email","E-mail","email",true],
  ["profissao","Profissão","text"], ["responsavel_nome","Nome do responsável (menores de 18)","text"],
  ["responsavel_telefone","Telefone do responsável","tel"],
  ["religiao","Religião",["Católica","Evangélica","Espírita","Sem religião","Outra"].map((r) => [r, r]),true],
  ["batizado","É batizado(a)?","simnao",true], ["primeira_eucaristia","Fez primeira eucaristia?","simnao",true],
  ["crismado","É crismado(a)?","simnao",true], ["paroquia","Paróquia","text"],
  ["participa_pastoral","Participa de pastoral?","simnao",true], ["pastoral_qual","Qual pastoral?","text"],
  ["cep","CEP","text",true], ["logradouro","Rua","text"], ["numero","Número","text"], ["complemento","Complemento","text"],
  ["bairro","Bairro","text"], ["cidade","Cidade","text",true], ["uf","UF","text",true],
  ["como_conheceu","Como conheceu o acampamento?","text",true], ["motivo","Por que quer participar?","longo",true],
  ["possui_vicio","Possui algum vício?","simnao",true], ["vicio_qual","Qual?","text"],
  ["restricoes_medicas","Restrições médicas","longo"], ["retiros_anteriores","Retiros anteriores","longo"],
];

export function validar(entrada, modalidades, qtdTermos) {
  const v = {}, erros = {};
  for (const [campo, , tipo, obrig] of CAMPOS) {
    v[campo] = String(entrada[campo] ?? "").trim();
    const max = tipo === "longo" ? 2000 : 200;
    if (obrig && !v[campo]) erros[campo] = "Campo obrigatório.";
    else if (v[campo].length > max) erros[campo] = `Máximo de ${max} caracteres.`;
    else if (v[campo] && Array.isArray(tipo) && !tipo.some(([x]) => x === v[campo])) erros[campo] = "Opção inválida.";
    else if (v[campo] && tipo === "simnao" && !["sim","nao"].includes(v[campo])) erros[campo] = "Opção inválida.";
  }
  v.email = v.email.toLowerCase(); v.uf = v.uf.toUpperCase(); v.cep = digitos(v.cep);
  v.nome_completo = v.nome_completo.replace(/\s+/g, " ");
  const idade = /^\d{4}-\d{2}-\d{2}$/.test(v.data_nascimento) ? idadeEm(v.data_nascimento) : null;
  if (v.nome_completo && (v.nome_completo.split(" ").length < 2 || v.nome_completo.length > 150)) erros.nome_completo = "Informe nome e sobrenome.";
  if (v.data_nascimento && (idade == null || idade < 5 || idade > 110)) erros.data_nascimento = "Data inválida.";
  if (v.telefone && digitos(v.telefone).length < 10) erros.telefone = "Informe o DDD.";
  if (v.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) erros.email = "E-mail inválido.";
  if (v.cep && v.cep.length !== 8) erros.cep = "CEP inválido.";
  if (v.uf && !/^[A-Z]{2}$/.test(v.uf)) erros.uf = "Use a sigla.";
  if (idade != null && idade < 18) {
    if (!v.responsavel_nome) erros.responsavel_nome = "Obrigatório para menores de 18 anos.";
    if (digitos(v.responsavel_telefone).length < 10) erros.responsavel_telefone = "Obrigatório, com DDD.";
  }
  if (v.participa_pastoral === "sim" && !v.pastoral_qual) erros.pastoral_qual = "Qual pastoral?";
  if (v.possui_vicio === "sim" && !v.vicio_qual) erros.vicio_qual = "Qual?";
  const mod = modalidades.find((m) => m.valor === v.modalidade);
  if (v.modalidade && !mod) erros.modalidade = "Opção inválida.";
  else if (mod?.sexo && v.sexo && mod.sexo !== v.sexo) erros.modalidade = "Modalidade restrita a outro sexo.";
  else if (mod && idade != null && !compativel(mod, idade, v.estado_civil)) erros.modalidade = "Não corresponde à idade ou estado civil.";
  for (let i = 0; i < qtdTermos; i++) if (entrada[`aceite_${i}`] !== "on") erros[`aceite_${i}`] = "É necessário aceitar.";
  return { valores: v, erros };
}
