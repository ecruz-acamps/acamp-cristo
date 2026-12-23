// Validação do formulário público de servos. As perguntas além das fixas são configuráveis.
import { cpfValido } from "./ficha-online.mjs";

export const TIPOS = { TEXTO_CURTO: "Texto curto", TEXTO_LONGO: "Texto longo", SIM_NAO: "Sim ou não", ESCOLHA_UMA: "Escolha uma", ESCOLHA_VARIAS: "Escolha várias", NUMERO: "Número", DATA: "Data" };
export const OUTRA = "__outra__";

export function validar(perguntas, todos) {
  // todos(chave) devolve a lista de valores enviados
  const um = (k, max = 200) => String(todos(k)[0] ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const erros = {};
  const nome = um("nome", 150), cpf = um("cpf", 30).replace(/\D/g, "");
  if (nome.split(" ").length < 2) erros.nome = "Escreva o nome completo.";
  if (!cpfValido(cpf)) erros.cpf = "CPF inválido.";
  const celular = (k) => { const c = um(k, 30).replace(/\D/g, ""); if (c.length < 10 || c.length > 13) erros[k] = "Informe o celular com DDD."; return c; };
  const simNao = (k) => { const v = um(k); if (v !== "Sim" && v !== "Não") erros[k] = "Responda Sim ou Não."; return v === "Sim"; };
  const dados = { celular: celular("celular"), casado: simNao("casado"), disponivel: simNao("disponivel"), respostas: [] };
  if (dados.casado) {
    dados.conjugeCampista = simNao("conjugeCampista");
    dados.conjugeNome = um("conjugeNome", 120);
    if (dados.conjugeNome.length < 3) erros.conjugeNome = "Informe o nome do cônjuge.";
    dados.conjugeCelular = celular("conjugeCelular");
  }
  for (const p of perguntas) {
    const k = `p_${p.id}`;
    const limite = p.tipo === "TEXTO_LONGO" ? 2000 : 200;
    let v = todos(k).map((x) => String(x).trim()).filter(Boolean);
    if (!v.length) { if (p.obrigatoria) erros[k] = "Resposta obrigatória."; continue; }
    let erro = "";
    if (p.tipo === "ESCOLHA_UMA" || p.tipo === "ESCOLHA_VARIAS") {
      v = v.map((x) => {
        if (x === OUTRA) { const t = um(`${k}_outra`); if (!p.permiteOutra || !t) erro = "Escreva o texto de “Outra”."; return t; }
        if (!p.opcoes.includes(x)) erro = "Opção inválida.";
        return x;
      });
      if (p.tipo === "ESCOLHA_UMA" && v.length > 1) erro = "Escolha apenas uma opção.";
    } else if (v.length > 1 || v[0].length > limite) erro = `Use no máximo ${limite} caracteres.`;
    else if (p.tipo === "SIM_NAO" && !["Sim", "Não"].includes(v[0])) erro = "Escolha Sim ou Não.";
    else if (p.tipo === "NUMERO" && !/^\d{1,9}([.,]\d+)?$/.test(v[0])) erro = "Digite um número.";
    else if (p.tipo === "DATA" && !/^\d{4}-\d{2}-\d{2}$/.test(v[0])) erro = "Informe uma data.";
    if (erro) erros[k] = erro;
    else dados.respostas.push({ titulo: p.titulo, valor: p.tipo === "ESCOLHA_VARIAS" ? v : v[0] });
  }
  if (um("lgpd") !== "on") erros.lgpd = "É preciso aceitar para enviar.";
  return { nome, cpf, dados, erros };
}
