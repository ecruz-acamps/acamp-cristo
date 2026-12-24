/** Importação de pré-fichas por planilha (CSV ou Excel), portada do app antigo de pré-fichas.
 * A data da pré-ficha da planilha é a data de entrada na fila; nada é inventado: o que não dá para importar com
 * segurança fica na lista de pendências, e o que pede conferência vai para o histórico da ficha. */
import { compativel, cpfValido, digitos, idadeEm } from "./prefichas.mjs";
import { ehXlsx, lerXlsx } from "./xlsx-ler.mjs";

export const COLUNAS_OBRIGATORIAS = ["nome", "data de nascimento", "sexo", "estado civil", "telefone", "cidade", "estado"];
export const COLUNAS = ["Nome", "CPF", "Data de nascimento", "Sexo", "Estado civil", "Telefone", "E-mail", "Cidade", "Estado", "CEP", "Rua",
  "Número", "Complemento", "Bairro", "Data da Pré-Ficha", "Aguardando Acampamento", "Onde Fui Campista", "Onde Fui Servo", "Profissão",
  "Religião", "Batizado", "Primeira Comunhão", "Crismado", "Paróquia", "Pastoral", "Instagram", "Facebook", "Como você conheceu",
  "Por que você quer participar", "Vícios", "Restrições médicas", "Retiros frequentados", "Nome do cônjuge", "CPF do cônjuge",
  "Data de casamento", "Casado no religioso", "Campistas conhecidos"];
const MAX_REGISTROS = 5000;

const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const limpar = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const cortar = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

function lerCsv(texto) {
  const t = texto.replace(/^\uFEFF/, "");
  const fim = t.search(/\r?\n/);
  const primeira = fim < 0 ? t : t.slice(0, fim);
  const sep = (primeira.match(/;/g) ?? []).length >= (primeira.match(/,/g) ?? []).length ? ";" : ",";
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  const fechar = () => { linha.push(campo); campo = ""; if (linha.some((x) => x !== "")) linhas.push(linha); linha = []; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c !== '"') campo += c; else if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
    else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; fechar(); }
    else campo += c;
  }
  fechar();
  return linhas;
}

/** Excel ou CSV (UTF-8 ou ANSI do Excel) → [{ numero (linha na planilha), valores: { coluna sem acento: texto } }] */
export function lerPlanilha(buffer) {
  let linhas;
  if (ehXlsx(buffer)) linhas = lerXlsx(buffer);
  else {
    let texto;
    try { texto = new TextDecoder("utf-8", { fatal: true }).decode(buffer); } catch { texto = new TextDecoder("windows-1252").decode(buffer); }
    linhas = lerCsv(texto);
  }
  if (linhas.length < 2) throw new Error("A planilha precisa do cabeçalho e de pelo menos uma linha.");
  const cabecalho = linhas[0].map(semAcento);
  const faltam = COLUNAS_OBRIGATORIAS.filter((c) => !cabecalho.includes(c));
  if (faltam.length) throw new Error(`Faltam colunas na planilha: ${faltam.join(", ")}.`);
  const registros = linhas.slice(1).map((l, i) => ({ numero: i + 2, l })).filter(({ l }) => l.some((x) => String(x ?? "").trim() !== ""))
    .map(({ numero, l }) => ({ numero, valores: Object.fromEntries(cabecalho.map((h, j) => [h, String(l[j] ?? "").trim()])) }));
  if (registros.length > MAX_REGISTROS) throw new Error(`Máximo de ${MAX_REGISTROS} linhas por vez: divida a planilha.`);
  return registros;
}

function dataBR(s) {
  const t = String(s ?? "").trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t), a, mes, d;
  if (m) [d, mes, a] = [+m[1], +m[2], +m[3]];
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) [a, mes, d] = [+m[1], +m[2], +m[3]];
  else return null;
  const dt = new Date(0);
  dt.setUTCFullYear(a, mes - 1, d);
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== d) return null;
  return { a, iso: `${String(a).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}

const ESTADO_CIVIL = { solteiro: "solteiro", solteira: "solteiro", casado: "casado", casada: "casado", "uniao estavel": "uniao_estavel",
  divorciado: "divorciado", divorciada: "divorciado", viuvo: "viuvo", viuva: "viuvo", separado: "divorciado", separada: "divorciado", padre: "solteiro" };
const NEGATIVO = /^(nao|nenhum[a]?|nada|n\/?a|-+|sem [a-z ]+|nao (tenho|possuo|ha|existe)( nenhum[a]?)?|nao se aplica)[.!]?$/;
const vazio = (s) => !s || NEGATIVO.test(semAcento(s));

const acharModalidade = (texto, modalidades) => {
  const k = semAcento(texto).replace(/^fac ii$/, "fac");
  return modalidades.find((m) => semAcento(m.rotulo) === k || m.valor === k);
};

/** "16º Sênior - São Padre Pio (Vermelha)" → { numero, modalidade, tribo } ou null. */
export function lerEdicao(texto, modalidades) {
  const m = /^(\d{1,4})\s*[º°o]?\s*(?:acampamento\s+(?:de\s+)?)?(.+?)\s*(?:\(([^()]*)\))?\s*$/i.exec(limpar(texto));
  if (!m) return null;
  const resto = m[2].split(/\s*[-–:]\s*/)[0];
  const palavras = resto.split(" ");
  for (let n = palavras.length; n > 0; n--) {
    const mod = acharModalidade(palavras.slice(0, n).join(" "), modalidades);
    if (mod) return { numero: +m[1], modalidade: mod.valor, tribo: limpar(m[3] ?? "") };
  }
  return null;
}

const CORES = { amarelo: "#f2c200", azul: "#1e5bd6", laranja: "#ef7d1a", marrom: "#7b4a1e", preto: "#222222", roxo: "#7b3fa8",
  verde: "#2e8b3e", vermelho: "#c62828", rosa: "#e0559b", cinza: "#7a7a7a", branco: "#d9d9d9" };
const raiz = (s) => semAcento(s).replace(/(a|o|as|os)$/, "");

/** Casa "Vermelha" com "Vermelho"; devolve a tribo cadastrada ou o nome novo com cor. */
export function casarTribo(texto, tribos) {
  if (!texto) return { tribo: "", cor: "" };
  const achada = tribos.find((t) => semAcento(t.nome) === semAcento(texto)) ?? tribos.find((t) => raiz(t.nome) === raiz(texto));
  if (achada) return { tribo: achada.nome, cor: achada.cor };
  const cor = Object.entries(CORES).find(([k]) => raiz(k) === raiz(texto));
  const nome = cor ? cor[0] : texto.toLowerCase();
  return { tribo: nome.charAt(0).toUpperCase() + nome.slice(1), cor: cor?.[1] ?? "#888888" };
}

/** Uma linha → { quarentena: motivo } ou { ficha, alertas }. */
export function mapearLinha({ valores: v }, { modalidades, tribos, hoje = new Date() }) {
  const g = (k) => v[k] ?? "";
  const comeca = (p) => { const k = Object.keys(v).find((x) => x.startsWith(p)); return k ? v[k] : ""; };
  const notas = [], alertas = [];
  const aviso = (t) => { notas.push(t); alertas.push(t); };
  const q = (motivo) => ({ quarentena: motivo });

  const nome = limpar(g("nome"));
  if (nome.length < 3 || nome.length > 150) return q("Nome vazio, curto demais ou com mais de 150 caracteres.");
  if (!nome.includes(" ")) aviso("Nome com uma palavra só: conferir o sobrenome.");

  // com "Data da Pré-Ficha" + "Aguardando Acampamento" está na fila; sem eles, mas com "Onde Fui Campista", já participou
  const naFila = !!(g("data da pre-ficha") && g("aguardando acampamento"));
  const campistaLinhas = g("onde fui campista").split(/\n+/).map(limpar).filter(Boolean);
  const lidas = campistaLinhas.map((t) => [t, lerEdicao(t, modalidades)]);
  const edicoes = lidas.filter(([, e]) => e).map(([, e]) => e);
  if (!naFila && !edicoes.length)
    return q(campistaLinhas.length ? `Sem pré-ficha e o acampamento feito está fora do padrão "Nº Modalidade - Local (Tribo)": "${campistaLinhas[0]}".`
      : "Sem data da pré-ficha e acampamento aguardado, e sem acampamento feito: não dá para saber onde colocar.");
  const mod = naFila ? acharModalidade(g("aguardando acampamento"), modalidades) : modalidades.find((m) => m.valor === edicoes.at(-1).modalidade);
  if (!mod) return q(`Modalidade desconhecida: "${g("aguardando acampamento")}". Cadastre em Configurações ou corrija.`);

  const nasc = dataBR(g("data de nascimento"));
  if (!nasc) return q(`Data de nascimento ilegível: "${g("data de nascimento")}".`);
  const idade = idadeEm(nasc.iso, hoje);
  if (nasc.a < 1900 || idade < 3 || idade > 110) return q(`Data de nascimento improvável: ${g("data de nascimento")}.`);
  const pre = naFila ? dataBR(g("data da pre-ficha")) : null;
  if (naFila && (!pre || pre.a < 2000 || new Date(`${pre.iso}T12:00:00Z`) > hoje)) return q(`Data da pré-ficha ilegível ou impossível: "${g("data da pre-ficha")}".`);

  const sexo = ["masculino", "feminino"].find((s) => s === semAcento(g("sexo")));
  if (!sexo) return q(`Sexo não reconhecido: "${g("sexo")}".`);
  const civil = ESTADO_CIVIL[semAcento(g("estado civil"))];
  if (!civil) return q(`Estado civil não reconhecido: "${g("estado civil")}".`);
  if (/separad|padre/.test(semAcento(g("estado civil")))) notas.push(`Estado civil original: ${g("estado civil")}.`);

  const tel = digitos(g("telefone"));
  if (tel.length < 10 || tel.length > 13) return q(`Telefone inválido: "${g("telefone")}".`);
  const cidade = limpar(g("cidade")), uf = limpar(g("estado")).toUpperCase();
  if (!cidade) return q("Cidade vazia.");
  if (!/^[A-Z]{2}$/.test(uf)) return q(`UF inválida: "${g("estado")}".`);

  const lerCpf = (bruto) => { let d = digitos(bruto); if (d.length >= 9 && d.length < 11) d = d.padStart(11, "0"); return cpfValido(d) ? d : ""; };
  const cpf = lerCpf(g("cpf")); // o Excel come o zero à esquerda
  if (!cpf && g("cpf")) aviso(`CPF da planilha inválido (${g("cpf")}): importada sem CPF.`);
  let email = limpar(g("email")).toLowerCase();
  if (email && (email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) { aviso(`E-mail da planilha inválido: ${email}`); email = ""; }
  const conjugeCpf = lerCpf(g("cpf do conjuge"));
  if (!conjugeCpf && g("cpf do conjuge")) aviso(`CPF do cônjuge inválido: ${g("cpf do conjuge")}.`);

  if (g("data de casamento")) notas.push(`Data de casamento: ${g("data de casamento")}.`);
  if (g("casado no religioso")) notas.push(`Casado(a) no religioso: ${g("casado no religioso")}.`);
  if (g("campistas conhecidos")) notas.push(`Campistas conhecidos: ${limpar(g("campistas conhecidos"))}`);
  if (g("onde fui servo")) notas.push(`Foi servo: ${g("onde fui servo").split(/\n+/).map(limpar).filter(Boolean).join("; ")}`);
  for (const [t, e] of lidas) if (!e) aviso(`Foi campista (texto fora do padrão, não registrado): ${t}`);
  if (naFila && !compativel(mod, idade, civil))
    aviso(`REVISAR MODALIDADE: aguarda ${mod.rotulo}, mas não corresponde à idade (${idade}) ou ao estado civil.`);

  const vicio = limpar(g("vicios")), pastoral = limpar(g("pastoral")), restricoes = limpar(g("restricoes medicas"));
  const simNao = (k) => (semAcento(g(k)) === "sim" ? "sim" : "nao");
  const dados = {
    sexo, estado_civil: civil, cpf, profissao: cortar(limpar(g("profissao")), 120),
    religiao: cortar(limpar(g("religiao")), 80), batizado: simNao("batizado"), primeira_eucaristia: simNao("primeira comunhao"),
    crismado: simNao("crismado"), paroquia: cortar(limpar(g("paroquia")), 150),
    participa_pastoral: vazio(pastoral) ? "nao" : "sim", pastoral_qual: vazio(pastoral) ? "" : cortar(pastoral, 150),
    instagram: cortar(limpar(g("instagram")), 100), facebook: cortar(limpar(g("facebook")), 150),
    cep: digitos(g("cep")).length === 8 ? digitos(g("cep")) : "", logradouro: cortar(limpar(g("rua")), 200),
    numero: cortar(limpar(g("numero")), 20), complemento: cortar(limpar(g("complemento")), 100), bairro: cortar(limpar(g("bairro")), 100),
    como_conheceu: cortar(limpar(comeca("como voce conheceu")), 200), motivo: cortar(limpar(comeca("por que voce quer")), 2000),
    possui_vicio: vazio(vicio) ? "nao" : "sim", vicio_qual: vazio(vicio) ? "" : cortar(vicio, 200),
    restricoes_medicas: vazio(restricoes) ? "" : cortar(restricoes, 1000), retiros_anteriores: cortar(limpar(g("retiros frequentados")), 1000),
    conjuge_nome: cortar(limpar(g("nome do conjuge")), 150), conjuge_cpf: conjugeCpf,
  };
  return {
    alertas,
    ficha: {
      criado_em: pre ? `${pre.iso} 12:00:00-03` : null, // meio-dia: o dia exibido é sempre o da planilha
      status: naFila ? "aguardando" : "participou", modalidade: mod.valor, nome_completo: nome, data_nascimento: nasc.iso,
      telefone: cortar(limpar(g("telefone")), 20), email: email || null, cidade: cortar(cidade, 100), uf,
      dados: Object.fromEntries(Object.entries(dados).filter(([, x]) => x)),
      observacao: cortar(["Importada de planilha.", ...notas].join("\n"), 4000),
      edicoes: edicoes.map((e) => ({ modalidade: e.modalidade, numero: e.numero, ...casarTribo(e.tribo, tribos) })),
    },
  };
}

const chaveNome = (f) => `${semAcento(f.nome_completo)}|${f.data_nascimento}`;

/** Confere a planilha contra o banco, sem gravar nada. Quem já está no sistema (CPF, ou nome e nascimento) fica de fora. */
export async function conferir(tx, registros, hoje = new Date()) {
  const modalidades = await tx`select valor, rotulo, regra, idade_min, idade_max, sexo from app.modalidade order by ordem`;
  const tribos = await tx`select nome, cor from app.tribo`;
  const existentes = await tx`select nome_completo, data_nascimento::text as data_nascimento, dados->>'cpf' as cpf from app.pre_ficha`;
  const edicoes = await tx`select modalidade, numero, encerrada_em from app.edicao`;
  const cpfs = new Set(existentes.map((x) => x.cpf).filter(Boolean)), nomes = new Set(existentes.map(chaveNome));
  const ed = new Map(edicoes.map((e) => [`${e.modalidade}:${e.numero}`, e]));
  const fichas = [], pendencias = [], novas = new Set();
  let ignoradas = 0, comAlerta = 0;
  for (const r of registros) {
    const m = mapearLinha(r, { modalidades, tribos, hoje });
    const pendencia = (motivo, tipo = "fora") => pendencias.push({ tipo, linha: r.numero, nome: limpar(r.valores.nome), motivo });
    if (m.quarentena) { pendencia(m.quarentena); continue; }
    const f = m.ficha, cpf = f.dados.cpf;
    if ((cpf && cpfs.has(cpf)) || nomes.has(chaveNome(f))) { ignoradas++; pendencia("Já está no sistema ou repetida na planilha (mesmo CPF, ou mesmo nome e nascimento).", "ignorada"); continue; }
    if (cpf) cpfs.add(cpf);
    nomes.add(chaveNome(f));
    for (const e of f.edicoes) {
      const k = `${e.modalidade}:${e.numero}`, ja = ed.get(k);
      if (!ja) novas.add(k);
      else if (!ja.encerrada_em) m.alertas.push(`A edição ${e.numero} está aberta: a participação não foi registrada.`);
    }
    if (m.alertas.length) { comAlerta++; pendencia(m.alertas.join(" "), "conferir"); }
    fichas.push(f);
  }
  return {
    fichas, pendencias,
    resumo: {
      linhas: registros.length, importar: fichas.length, naFila: fichas.filter((f) => f.status === "aguardando").length,
      jaParticiparam: fichas.filter((f) => f.status === "participou").length, fora: pendencias.filter((p) => p.tipo === "fora").length,
      ignoradas, comAlerta, edicoesNovas: novas.size,
    },
  };
}

export const modeloCsv = () => `\uFEFF${COLUNAS.join(";")}\r\n`;
