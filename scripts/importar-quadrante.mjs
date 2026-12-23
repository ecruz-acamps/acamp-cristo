// Importa pessoas, setores, edições, servos, formações, pagamentos, Cerco e líderes de tribo do Quadrante antigo.
//   DATABASE_ADMIN_URL=... npm run importar-quadrante -- <slug> <caminho/quadrante.db> [--simular]
// O arquivo é só lido (use uma cópia do backup). Tudo roda numa transação. Pode repetir: o que já veio é ignorado.
// NÃO traz: fichas de neocampistas, logins, geladeira, evangelização, fotos e inscrições de servos.
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";

const [slug, arquivo, opcao] = process.argv.slice(2);
const { DATABASE_ADMIN_URL } = process.env;
if (!slug || !arquivo || !DATABASE_ADMIN_URL || (opcao && opcao !== "--simular")) {
  console.error("Uso: DATABASE_ADMIN_URL=... npm run importar-quadrante -- <slug> <quadrante.db> [--simular]");
  process.exit(1);
}
const origem = new DatabaseSync(arquivo, { readOnly: true });
const ler = (tabela) => origem.prepare(`select * from "${tabela}" order by id`).all();
const destino = postgres(DATABASE_ADMIN_URL, { max: 1, onnotice: () => {} });
const SIMULACAO = Symbol("simulacao");

const CAMISETAS = ["PP","P","M","G","GG","X1","X2","X3","XG","X4"];
const FORMAS = ["DINHEIRO","PIX","DÉBITO","ISENTO","PAGO OUTRA MISSAO"];
const FUNCOES = ["COORDENADOR","AUXILIAR","APOIO","INTEGRANTE"];
const STATUS = ["ATIVO","RECUSOU","DESISTIU"];
const CORES = { AZUL: "Azul", VERMELHA: "Vermelho", VERDE: "Verde", AMARELA: "Amarelo", LARANJA: "Laranja", ROXA: "Roxo", PRETA: "Preto", MARROM: "Marrom" };
const texto = (v) => String(v ?? "").trim() || null;
const chave = (v) => String(v ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toUpperCase();
const digitos = (v) => String(v ?? "").replace(/\D/g, "");
const data = (v) => (v == null || v === "" ? null : new Date(typeof v === "bigint" ? Number(v) : v));
const presenca = (v) => (chave(v) === "SIM" ? true : chave(v) === "NAO" ? false : null);
const camiseta = (v) => (CAMISETAS.includes(chave(v)) ? chave(v) : null);
const sexo = (v) => (chave(v).startsWith("M") ? "masculino" : chave(v).startsWith("F") ? "feminino" : null);

const resumo = { pessoas: 0, ligadasAFicha: 0, edicoes: 0, servos: 0, lideres: 0 };
const avisos = new Map();
const avisar = (motivo, quem) => avisos.set(motivo, [...(avisos.get(motivo) ?? []), quem]);

try {
  await destino.begin(async (tx) => {
    const [camp] = await tx`select id from app.acampamento where slug = ${slug} for update`;
    if (!camp) throw new Error(`Acampamento "${slug}" não existe. Crie antes com criar-acampamento.`);
    const a = camp.id;

    // pessoas: por origem; senão, pelo nome quando é único dos dois lados; senão, cria
    const pessoas = ler("Pessoa");
    const nomesOrigem = Map.groupBy(pessoas, (p) => chave(p.nome));
    const atuais = await tx`select id, nome, origem_quadrante, pre_ficha_id from app.pessoa where acampamento_id = ${a}`;
    const porOrigem = new Map(atuais.filter((p) => p.origem_quadrante != null).map((p) => [p.origem_quadrante, p.id]));
    const soltas = Map.groupBy(atuais.filter((p) => p.origem_quadrante == null), (p) => chave(p.nome));
    const usadas = new Set(atuais.map((p) => p.pre_ficha_id).filter(Boolean));
    const fichas = Map.groupBy(await tx`select id, nome_completo, telefone from app.pre_ficha where acampamento_id = ${a}`, (f) => chave(f.nome_completo));
    const idPessoa = new Map();
    for (const p of pessoas) {
      const id = Number(p.id);
      if (porOrigem.has(id)) { idPessoa.set(id, porOrigem.get(id)); continue; }
      const k = chave(p.nome);
      const unica = soltas.get(k)?.length === 1 && nomesOrigem.get(k).length === 1 ? soltas.get(k)[0] : null;
      const tel = digitos(p.celular).slice(-9);
      const candidatas = tel.length >= 8 ? (fichas.get(k) ?? []).filter((f) => digitos(f.telefone).endsWith(tel) && !usadas.has(f.id)) : [];
      const ficha = !unica?.pre_ficha_id && candidatas.length === 1 ? candidatas[0].id : null;
      if (ficha) { usadas.add(ficha); resumo.ligadasAFicha++; }
      const campos = {
        cpf: texto(p.cpf), celular: texto(p.celular), email: texto(p.email), cidade: texto(p.cidade), bairro: texto(p.bairro),
        endereco: texto(p.endereco), paroquia: texto(p.paroquia), nascimento: texto(p.aniversario), sexo: sexo(p.sexo),
        camiseta: camiseta(p.camiseta), bloqueada_em: data(p.bloqueadaEm), bloqueio_motivo: texto(p.bloqueioMotivo), origem_quadrante: id,
      };
      if (p.bloqueadaEm) avisar("pessoas bloqueadas (continuam sem poder ser adicionadas)", p.nome);
      if (unica) {
        // completa só o que está vazio
        await tx`update app.pessoa set ${tx(Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== null)))},
          pre_ficha_id = coalesce(pre_ficha_id, ${ficha}) where id = ${unica.id}`;
        idPessoa.set(id, unica.id);
      } else {
        const [nova] = await tx`insert into app.pessoa ${tx({ ...campos, acampamento_id: a, nome: p.nome.trim(), pre_ficha_id: ficha })} returning id`;
        idPessoa.set(id, nova.id);
        resumo.pessoas++;
      }
    }

    const setores = new Map((await tx`select id, nome from app.setor where acampamento_id = ${a}`).map((s) => [chave(s.nome), s.id]));
    const setorId = async (nome) => {
      const k = chave(nome) || "SEM SETOR";
      if (!setores.has(k)) {
        const [s] = await tx`insert into app.setor (acampamento_id, nome) values (${a}, ${texto(nome)?.toUpperCase() ?? "SEM SETOR"}) returning id`;
        setores.set(k, s.id);
        avisar("setores criados", k);
      }
      return setores.get(k);
    };

    const servos = ler("Servo"), tribos = ler("Tribo"), lideres = ler("TriboLider");
    const idServo = new Map();
    for (const m of ler("Missao")) {
      const modalidade = chave(m.tipo).toLowerCase(), numero = Number(m.ano);
      if (!(numero > 0)) { avisar("missões sem número de edição (não importadas)", m.nome); continue; }
      await tx`insert into app.modalidade (acampamento_id, valor, rotulo, regra, idade_min, idade_max, ordem, ativa)
        values (${a}, ${modalidade}, ${texto(m.tipo)}, ${modalidade === "casais" ? "casais" : "idade"}, 18, 200, 90, false) on conflict do nothing`;
      let [e] = await tx`select id, encerrada_em from app.edicao where acampamento_id = ${a} and modalidade = ${modalidade} and numero = ${numero}`;
      if (!e) {
        [e] = await tx`insert into app.edicao (acampamento_id, modalidade, numero, data_inicio, data_fim)
          values (${a}, ${modalidade}, ${numero}, ${texto(m.dataInicio)}, ${texto(m.dataFim)}) returning id, encerrada_em`;
        resumo.edicoes++;
      }
      const [{ vazia }] = await tx`select not exists (select 1 from app.servo where edicao_id = ${e.id}) as vazia`;
      // a edição precisa estar aberta para receber os dados; volta ao estado certo no fim
      await tx`update app.edicao set encerrada_em = null where id = ${e.id}`;
      if (vazia) await tx`update app.edicao set valor_interna = ${m.valorInterna}, valor_externa = ${m.valorExterna},
        cerco_max = ${Math.min(Math.max(Number(m.cercoMaxPorHorario) || 15, 1), 500)} where id = ${e.id}`;

      for (const s of servos.filter((x) => x.missaoId === m.id)) {
        const pessoa = idPessoa.get(Number(s.pessoaId));
        const quem = `${pessoas.find((p) => p.id === s.pessoaId)?.nome} (${m.nome})`;
        const funcao = chave(s.funcao), status = chave(s.status), forma = chave(s.pagamentoForma).replace("DEBITO", "DÉBITO");
        if (s.funcao && !FUNCOES.includes(funcao)) avisar("função desconhecida (virou integrante)", quem);
        if (forma && !FORMAS.includes(forma)) avisar("forma de pagamento desconhecida (ficou em branco)", quem);
        const hora = /^(\d{1,2}):/.exec(s.cercoHorario ?? "");
        const faltas = [s.formacao1, s.formacao2, s.formacao3].map(presenca);
        const [novo] = await tx`insert into app.servo (acampamento_id, edicao_id, pessoa_id, setor_id, funcao, status, confirmado, motivo,
            formacao1, formacao2, formacao3, motivo_falta1, motivo_falta2, motivo_falta3, cerco_hora, observacoes)
          values (${a}, ${e.id}, ${pessoa}, ${await setorId(s.setor)}, ${FUNCOES.includes(funcao) ? funcao : "INTEGRANTE"},
            ${STATUS.includes(status) ? status : "ATIVO"}, ${!!s.confirmado},
            ${status === "RECUSOU" ? texto(s.motivoRecusou) : status === "DESISTIU" ? texto(s.motivoDesistiu) : null},
            ${faltas[0]}, ${faltas[1]}, ${faltas[2]}, ${texto(s.motivoFalta1 ?? s.motivoFalta)}, ${texto(s.motivoFalta2)}, ${texto(s.motivoFalta3)},
            ${hora && Number(hora[1]) < 24 ? Number(hora[1]) : null}, ${texto(s.observacoes)})
          on conflict (edicao_id, pessoa_id) do nothing returning id`;
        if (!novo) {
          const [ja] = await tx`select id from app.servo where edicao_id = ${e.id} and pessoa_id = ${pessoa}`;
          idServo.set(s.id, ja.id);
          continue;
        }
        idServo.set(s.id, novo.id);
        resumo.servos++;
        const valor = s.pagamentoValor == null || s.pagamentoValor < 0 ? null : s.pagamentoValor;
        await tx`insert into app.servo_pagamento (servo_id, acampamento_id, forma, valor, pago)
          values (${novo.id}, ${a}, ${FORMAS.includes(forma) ? forma : null}, ${valor}, ${!!s.pago})`;
        if (camiseta(s.camiseta)) await tx`update app.pessoa set camiseta = ${camiseta(s.camiseta)} where id = ${pessoa}`;
      }

      for (const t of tribos.filter((x) => x.missaoId === m.id)) {
        const nome = CORES[chave(t.nome).replace("TRIBO ", "")] ?? texto(t.nome);
        for (const l of lideres.filter((x) => x.triboId === t.id && idServo.has(x.servoId))) {
          let [tribo] = await tx`select id from app.tribo where acampamento_id = ${a} and nome = ${nome}`;
          if (!tribo) {
            const cor = /^#[0-9a-fA-F]{6}$/.test(t.cor ?? "") ? t.cor.toLowerCase() : nome === "Vermelho" ? "#fe0113" : "#888888";
            [tribo] = await tx`insert into app.tribo (acampamento_id, nome, cor) values (${a}, ${nome}, ${cor}) returning id`;
            avisar("tribos criadas (passam a entrar em todo sorteio)", nome);
          }
          resumo.lideres += (await tx`insert into app.tribo_lider (acampamento_id, edicao_id, servo_id, tribo_id)
            values (${a}, ${e.id}, ${idServo.get(l.servoId)}, ${tribo.id}) on conflict do nothing`).count;
        }
      }

      const encerrada = e.encerrada_em ?? data(m.encerradaEm);
      if (encerrada) await tx`update app.edicao set encerrada_em = ${encerrada} where id = ${e.id}`;
      else avisar("edições que ficaram ABERTAS (confira e encerre as antigas)", m.nome);
    }
    if (opcao === "--simular") throw SIMULACAO;
  });
} catch (e) {
  if (e !== SIMULACAO) throw e;
  console.log("SIMULAÇÃO: nada foi gravado.");
} finally {
  await destino.end();
}
console.log("Importado:", resumo);
for (const [motivo, quem] of avisos) console.log(`- ${motivo}: ${[...new Set(quem)].join(", ")}`);
