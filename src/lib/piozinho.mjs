// São Piozinho. O Gemini (plano gratuito) só ESCOLHE qual consulta responde à pergunta: nenhum dado do banco é enviado a ele,
// e os nomes escritos na pergunta vão trocados por NOME1, NOME2. Quem consulta e escreve a resposta é o sistema.
import { pode } from "./permissoes.mjs";
import { nuncaServiram } from "./nunca-serviram.mjs";

export const MODELO_PADRAO = "gemini-3.8-flash";
const limpa = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const COMUNS = new Set(`a o as os um uma e ou de da do das dos em no na nos nas com sem por para pra que qual quais quem quando onde como
quanto quanta quantos quantas tem temos esta estao estava foi foram ja nao sim mais menos me mostre mostra diga liste lista sobre situacao
pre ficha fichas prefichas fila espera aguardando confirmado confirmados contato desistiu desistencias acampamento acampamentos acampou
campista campistas neocampista servo servos serviu serviram servir nunca tribo tribos missao missoes edicao edicoes nucleo nucleos quadrante
pessoa pessoas senior juvenil mirim casais casal feminino masculino vermelha azul verde amarela laranja roxa rosa preta branca marrom cinza
janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro sao piozinho padre santo oi ola bom dia boa tarde noite
ele ela eles elas seu sua posicao numero total ultimo ultima proximo proxima este esta esse essa ano`.split(/\s+/));
const LIGA = new Set(["de", "da", "do", "das", "dos", "e"]);

/** Troca nomes por NOMEn e apaga e-mails, CPFs e telefones. `nomes` = palavras de nomes cadastrados; `liberadas` = rótulos do sistema. */
export function mascarar(pergunta, nomes, liberadas = []) {
  const rotulos = new Set(liberadas.flatMap((l) => limpa(l).split(/[^a-z]+/)));
  const livres = new Set([...COMUNS, ...rotulos]);
  const texto = pergunta.replace(/[^\s@]+@[^\s@]+/g, "(e-mail)").replace(/\d[\d.\-/() ]{5,}\d/g, "(número)");
  const partes = texto.split(/([\p{L}'’]+)/u); // índices ímpares são palavras
  const marcar = partes.map((p, i) => {
    if (i % 2 === 0) return false;
    const n = limpa(p);
    if (p === "NOME" || livres.has(n)) return false;
    // nome cadastrado, ou palavra com inicial maiúscula no meio da frase
    return nomes.has(n) || (/^\p{Lu}/u.test(p) && i > 1 && !/[.!?]/.test(partes[i - 1]));
  });
  const mapa = {};
  let saida = "", quantos = 0;
  for (let i = 0; i < partes.length; i++) {
    if (!marcar[i]) { saida += partes[i]; continue; }
    let fim = i; // junta "Maria da Silva" num só
    for (let j = i + 2; j < partes.length; j += 2) {
      if (partes.slice(fim + 1, j).some((s, k) => k % 2 === 0 && s.trim())) break;
      // sobrenome que também é palavra comum ("Maria Rosa"): colado no nome e com maiúscula, vai junto
      const colado = j === fim + 2 && /^\p{Lu}/u.test(partes[j]) && !rotulos.has(limpa(partes[j]));
      if (marcar[j] || colado) fim = j; else if (!LIGA.has(limpa(partes[j])) || limpa(partes[j]) === "e") break; // "e" separa duas pessoas
    }
    const chave = `NOME${++quantos}`;
    mapa[chave] = partes.slice(i, fim + 1).join("");
    saida += chave;
    i = fim;
  }
  return { texto: saida, mapa };
}

const modalidade = { type: "string", description: "Nome da modalidade, se a pergunta citar (ex.: Sênior, Juvenil)" };
const fer = (name, description, properties = {}, required = []) => ({ type: "function", name, description, parameters: { type: "object", properties, required } });
export const FERRAMENTAS = [
  fer("fila", "Quantas pessoas estão na fila de espera, confirmadas etc., por modalidade.", { modalidade }),
  fer("pessoa", "Situação de UMA pessoa: pré-ficha, posição na fila, se já acampou ou serviu.", { nome: { type: "string", description: "O nome como aparece na pergunta (ex.: NOME1)" } }, ["nome"]),
  fer("edicoes", "Acampamentos (missões/edições) realizados ou abertos: datas, quantos campistas e servos.", { modalidade, numero: { type: "integer" } }),
  fer("tribos", "Quantos campistas há em cada tribo de um acampamento.", { modalidade, numero: { type: "integer", description: "Número da edição" } }, ["numero"]),
  fer("nunca_serviram", "Quantos foram campistas e nunca serviram.", { modalidade }),
  fer("nao_sei", "Use quando nenhuma outra consulta responde à pergunta."),
];

export async function escolher(texto, env = process.env, buscar = fetch) {
  const r = await buscar("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST", signal: AbortSignal.timeout(20000),
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({ model: env.GEMINI_MODELO || MODELO_PADRAO, input: texto, tools: FERRAMENTAS, store: false, generation_config: { tool_choice: "any" } }),
  });
  if (!r.ok) throw Object.assign(new Error(`Gemini respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`), { status: r.status });
  const passo = (await r.json()).steps?.find((s) => s.type === "function_call");
  return { nome: passo?.name ?? "nao_sei", args: passo?.arguments ?? {} };
}

const STATUS = { aguardando: "Aguardando", em_contato: "Em contato", confirmado: "Confirmado", desistiu: "Desistiu", participou: "Já participou", retirado: "Retirado da fila" };
const dia = (d) => d ? new Date(d).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : null;
const AJUDA = "Posso responder sobre a fila de espera, a situação de uma pessoa, os acampamentos, as tribos e quem nunca serviu.";

/** Executa a consulta escolhida dentro do contexto do usuário (o RLS vale). Devolve { titulo, linhas }. */
export async function consultar(tx, permissoes, nome, args, mapa = {}) {
  const real = (v) => String(v ?? "").replace(/NOME\d+/g, (k) => mapa[k] ?? k).trim().slice(0, 100);
  const nega = { titulo: "Sem acesso", linhas: ["O seu perfil não permite ver essa informação."] };
  if (nome === "nao_sei" || !FERRAMENTAS.some((f) => f.name === nome)) return { titulo: "Ainda não sei responder", linhas: [AJUDA] };
  if (!pode(permissoes, "prefichas.ver")) return nega;
  const quadrante = pode(permissoes, "quadrante.ver") || pode(permissoes, "quadrante.editar");

  const tipos = await tx`select valor, rotulo, regra from app.modalidade order by ordem`;
  const pedida = limpa(real(args.modalidade));
  const tipo = pedida ? tipos.find((t) => limpa(t.rotulo) === pedida || limpa(t.valor) === pedida) : null;
  if (pedida && !tipo) return { titulo: "Modalidade não encontrada", linhas: [`As modalidades são: ${tipos.map((t) => t.rotulo).join(", ")}.`] };
  const mod = tipo?.valor ?? null;
  const rotulo = (v) => tipos.find((t) => t.valor === v)?.rotulo ?? v;
  const numero = Number.isInteger(Number(args.numero)) && Number(args.numero) > 0 && Number(args.numero) < 100000 ? Number(args.numero) : null;

  if (nome === "fila") {
    const l = await tx`select modalidade, status, count(*)::int as n from app.pre_ficha
      where status in ('aguardando','em_contato','confirmado') and (${mod}::text is null or modalidade = ${mod}) group by 1,2 order by 1,2`;
    const por = new Map();
    for (const r of l) por.set(r.modalidade, [...(por.get(r.modalidade) ?? []), `${STATUS[r.status]}: ${r.n}`]);
    return { titulo: "Fila de espera", linhas: por.size ? [...por].map(([m, v]) => `${rotulo(m)}: ${v.join(", ")}`) : ["Ninguém na fila."] };
  }

  if (nome === "pessoa") {
    const busca = limpa(real(args.nome));
    if (busca.length < 3) return { titulo: "Qual pessoa?", linhas: ["Escreva o nome com pelo menos 3 letras."] };
    const palavras = busca.split(/\s+/).filter((p) => !LIGA.has(p));
    const bate = (n) => palavras.every((p) => limpa(n).includes(p));
    const fichas = (await tx`select f.id::text, f.nome_completo as nome, f.modalidade, f.status, p.posicao::int as posicao,
        (select string_agg(e.numero || 'º', ', ' order by e.numero) from app.participacao pa join app.edicao e on e.id = pa.edicao_id where pa.pre_ficha_id = f.id) as em
      from app.pre_ficha f left join app.fila p on p.id = f.id order by f.nome_completo`).filter((f) => bate(f.nome));
    const linhas = fichas.slice(0, 10).map((f) => [`${f.nome} — ${rotulo(f.modalidade)}: ${STATUS[f.status] ?? f.status}`,
      f.posicao && `${f.posicao}º na fila`, f.em && `acampamento ${f.em}`].filter(Boolean).join(", "));
    if (quadrante) {
      const pessoas = (await tx`select id::text, nome from app.pessoa order by nome`).filter((p) => bate(p.nome)).slice(0, 10);
      const servicos = pessoas.length ? await tx`select pessoa_id::text, status, missao from app.servicos_de_todos()` : [];
      for (const p of pessoas) {
        const s = servicos.filter((x) => x.pessoa_id === p.id && !["recusou", "desistiu"].includes(x.status));
        if (s.length) linhas.push(`${p.nome} — serviu ou está servindo em: ${s.map((x) => x.missao).join(", ")}`);
      }
    }
    if (fichas.length > 10) linhas.push(`Há mais ${fichas.length - 10} com esse nome. Escreva o sobrenome.`);
    return { titulo: "Pessoa", linhas: linhas.length ? linhas : ["Não encontrei ninguém com esse nome."] };
  }

  if (nome === "edicoes") {
    const l = await tx`select e.numero, e.modalidade, e.data_inicio, e.data_fim, e.encerrada_em is not null as encerrada,
        (select count(*)::int from app.participacao p where p.edicao_id = e.id) as campistas,
        (select count(*)::int from app.servo s where s.edicao_id = e.id and s.status not in ('recusou','desistiu')) as servos
      from app.edicao e where (${mod}::text is null or e.modalidade = ${mod}) and (${numero}::int is null or e.numero = ${numero})
      order by e.encerrada_em is not null, e.data_inicio desc nulls last, e.numero desc limit 10`;
    return { titulo: "Acampamentos", linhas: l.length ? l.map((e) => [`${e.numero}º ${rotulo(e.modalidade)} (${e.encerrada ? "encerrado" : "aberto"})`,
      dia(e.data_inicio) && `${dia(e.data_inicio)}${dia(e.data_fim) ? " a " + dia(e.data_fim) : ""}`,
      `${e.campistas} campistas`, quadrante && `${e.servos} servos`].filter(Boolean).join(", ")) : ["Nenhum acampamento encontrado."] };
  }

  if (nome === "tribos") {
    const l = await tx`select e.modalidade, t.nome, count(*)::int as n from app.participacao p join app.edicao e on e.id = p.edicao_id
        left join app.tribo t on t.id = p.tribo_id
      where e.numero = ${numero} and (${mod}::text is null or e.modalidade = ${mod}) group by 1,2 order by 1,2`;
    return { titulo: `Tribos do ${numero ?? "?"}º acampamento`,
      linhas: l.length ? l.map((r) => `${rotulo(r.modalidade)} — ${r.nome ?? "sem tribo"}: ${r.n}`) : ["Não encontrei campistas nesse acampamento."] };
  }

  // nunca_serviram
  if (!quadrante) return nega;
  const alvo = tipo ?? tipos.find((t) => t.regra === "senior") ?? tipos[0];
  const campistas = await tx`select f.id::text as ficha, f.nome_completo as nome, f.dados->>'cpf' as cpf, e.id::text as edicao, e.numero,
      e.encerrada_em is not null as encerrada from app.participacao p join app.pre_ficha f on f.id = p.pre_ficha_id
      join app.edicao e on e.id = p.edicao_id where e.modalidade = ${alvo?.valor ?? ""}`;
  const pessoas = await tx`select id::text, nome, cpf, pre_ficha_id::text from app.pessoa`;
  const servicos = await tx`select pessoa_id::text, status, missao, encerrada from app.servicos_de_todos()`;
  const lista = nuncaServiram([...campistas], [...pessoas], [...servicos]);
  return { titulo: "Nunca serviram", linhas: [`${lista.length} pessoa(s) que acamparam no ${alvo?.rotulo ?? ""} nunca serviram.`, "A lista completa está no menu Nunca serviram."] };
}

/** Palavras que formam nomes cadastrados neste acampamento, e os rótulos que não são nomes. */
export async function vocabulario(tx) {
  const nomes = await tx`select nome_completo as nome from app.pre_ficha union select nome from app.pessoa`;
  const rotulos = await tx`select rotulo as r from app.modalidade union all select nome from app.tribo`;
  return { nomes: new Set(nomes.flatMap((n) => limpa(n.nome).split(/[^a-z]+/)).filter((p) => p.length > 1)), rotulos: rotulos.map((x) => x.r) };
}
