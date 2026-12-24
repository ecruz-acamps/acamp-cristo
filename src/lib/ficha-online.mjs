// Ficha online: validação do formulário público, contra-senha e faixas de números.
export const CAMISETAS = ["PP","P","M","G","GG","X1","X2","X3","XG","X4"];
export const RESPONSAVEIS = 3;
export const SELFIE_MAX = 300 * 1024;
export const ROTULOS = { DISPONIVEL: "Não preenchida", ENVIADA: "Aguardando o núcleo", DEVOLVIDA: "Devolvida", APROVADA: "Aprovada" };

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/I/L
export const contraSenha = (sorteio) => Array.from({ length: 8 }, () => ALFABETO[sorteio(ALFABETO.length)]).join("");
export const normalizarSenha = (v) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const formatarSenha = (s) => `${s.slice(0, 4)}-${s.slice(4)}`;

export function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const digito = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); return ((s * 10) % 11) % 10; };
  return digito(9) === Number(c[9]) && digito(10) === Number(c[10]);
}

export const HORARIOS = [["jejum", "Jejum"], ["manha", "Manhã"], ["meioDia", "Meio-dia"], ["noite", "Noite"]];
/** Remédios em linhas [rótulo, texto]. Ficha antiga, de um campo só, continua aparecendo. */
export function remediosPorHorario(d) {
  if (d?.remedio !== "sim") return [];
  const linhas = HORARIOS.map(([k, r]) => [r, d.medicacao?.[k]]).filter(([, v]) => v);
  return linhas.length ? linhas : d.remedios ? [["Remédios", d.remedios]] : [];
}

const MARCAS = ["batizado", "comunhao", "crismado", "casouIgreja", "segundaUniao"];
const semAcento = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function validar(e, qtdTermos, hoje = new Date()) {
  const erros = {};
  const t = (k, max = 300) => String(e[k] ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const d = {};
  const obrig = (k, msg, max) => { d[k] = t(k, max); if (!d[k]) erros[k] = msg; };
  const numeros = (k) => t(k, 30).replace(/\D/g, "");

  d.nome = t("nome", 150);
  if (d.nome.split(" ").length < 2) erros.nome = "Escreva o nome completo.";
  d.nascimento = t("nascimento", 10);
  const n = new Date(`${d.nascimento}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.nascimento) || Number.isNaN(n.getTime()) || n.toISOString().slice(0, 10) !== d.nascimento
    || n > hoje || n.getUTCFullYear() < hoje.getUTCFullYear() - 110) erros.nascimento = "Informe a data de nascimento.";
  d.sexo = t("sexo");
  if (!["masculino", "feminino"].includes(d.sexo)) erros.sexo = "Escolha o sexo.";
  d.celular = numeros("celular");
  if (d.celular.length < 10 || d.celular.length > 11) erros.celular = "Informe o celular com DDD.";
  d.telefoneFixo = numeros("telefoneFixo") || null;
  d.email = t("email", 200) || null;
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) erros.email = "E-mail inválido.";
  d.cep = numeros("cep") || null;
  if (d.cep && d.cep.length !== 8) erros.cep = "O CEP tem 8 números.";
  obrig("endereco", "Informe a rua.");
  obrig("numero_endereco", "Informe o número (ou S/N).", 20);
  obrig("bairro", "Informe o bairro.", 80);
  obrig("cidade", "Informe a cidade.", 80);
  d.uf = t("uf", 2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(d.uf)) erros.uf = "UF com duas letras.";
  d.cpf = numeros("cpf");
  if (!cpfValido(d.cpf)) erros.cpf = "CPF inválido.";
  d.rg = t("rg", 30) || null;

  let altura = Number(t("altura").replace(",", "."));
  if (altura > 3) altura /= 100;
  d.altura = t("altura") ? Math.round(altura * 100) / 100 : null;
  if (d.altura !== null && !(d.altura >= 0.5 && d.altura <= 2.5)) erros.altura = "Altura em metros (ex.: 1,70).";
  d.peso = t("peso") ? Number(t("peso").replace(",", ".")) : null;
  if (d.peso !== null && !(d.peso >= 20 && d.peso <= 300)) erros.peso = "Peso em kg (ex.: 72).";
  d.camiseta = t("camiseta");
  if (!CAMISETAS.includes(d.camiseta)) erros.camiseta = "Escolha o tamanho.";

  for (const k of MARCAS) d[k] = !!e[k];
  for (const k of ["redeSocial", "pastoral", "alergia", "restricao", "vicio", "parente", "quemConvidou"]) d[k] = t(k, 500) || null;
  d.remedio = t("remedio");
  if (!["sim", "nao"].includes(d.remedio)) erros.remedio = "Responda se toma remédio.";
  d.medicacao = d.remedio === "sim" ? Object.fromEntries(HORARIOS.map(([k]) => [k, t(`med_${k}`, 500)])) : null;
  if (d.medicacao && !Object.values(d.medicacao).some(Boolean)) erros.medicacao = "Escreva os remédios e a quantidade em cada horário.";
  const temAlergia = t("temAlergiaMed");
  if (!["sim", "nao"].includes(temAlergia)) erros.temAlergiaMed = "Responda se tem alergia a medicamento.";
  d.alergiaMedicacao = temAlergia === "sim" ? t("alergiaMedicacao", 500) || null : null;
  if (temAlergia === "sim" && !d.alergiaMedicacao) erros.alergiaMedicacao = "Qual medicamento causa alergia?";
  obrig("motivo", "Conte o que o levou a querer participar.", 2000);

  d.responsaveis = [];
  for (let i = 1; i <= RESPONSAVEIS; i++) {
    const r = { nome: t(`resp${i}_nome`, 150), parentesco: t(`resp${i}_parentesco`, 60), telefone: numeros(`resp${i}_telefone`) };
    if (!r.nome && !r.parentesco && !r.telefone) continue;
    if (!r.nome) erros[`resp${i}_nome`] = "Nome do responsável.";
    if (!r.parentesco) erros[`resp${i}_parentesco`] = "Parentesco.";
    if (r.telefone.length < 10 || r.telefone.length > 11) erros[`resp${i}_telefone`] = "Telefone com DDD.";
    d.responsaveis.push(r);
  }
  if (!d.responsaveis.length) erros.resp1_nome = "Informe pelo menos um responsável.";

  for (let i = 0; i < qtdTermos; i++) if (!e[`termo${i}`]) erros[`termo${i}`] = "É preciso concordar para enviar.";
  d.assinatura = t("assinatura", 150);
  if (!d.assinatura || semAcento(d.assinatura) !== semAcento(d.nome)) erros.assinatura = "Assine com o mesmo nome completo da ficha.";
  return { dados: d, erros };
}

/** Cria os cartões de uma faixa; pula nº que já existe (online ou em ficha de papel). */
export async function criarFaixa(tx, a, edicaoId, nucleoId, de, ate, sorteio) {
  if (!Number.isInteger(de) || !Number.isInteger(ate) || de < 1 || ate < de || ate > 9999 || ate - de >= 300) return 0;
  const [e] = await tx`select 1 from app.edicao where id = ${edicaoId} and encerrada_em is null for update`;
  if (!e) return 0;
  const usados = new Set((await tx`select numero from app.participacao where edicao_id = ${edicaoId} and numero is not null
    union select numero from app.ficha_online where edicao_id = ${edicaoId}`).map((x) => x.numero));
  let criadas = 0;
  for (let n = de; n <= ate; n++) {
    if (usados.has(n)) continue;
    await tx`insert into app.ficha_online (acampamento_id, edicao_id, numero, nucleo_id, contra_senha)
      values (${a}, ${edicaoId}, ${n}, ${nucleoId}, ${contraSenha(sorteio)})`;
    criadas++;
  }
  return criadas;
}
