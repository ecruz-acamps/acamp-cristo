// Importa a fila do app antigo (pre-fichas_acampamento) para um acampamento.
//   ORIGEM_DATABASE_URL=... DATABASE_ADMIN_URL=... npm run importar-prefichas -- <slug> [--simular]
// A origem é só lida. Tudo roda numa transação: se a ordem da fila não bater, nada é gravado.
// Pode repetir: fichas já importadas são ignoradas (alterações posteriores NÃO são sincronizadas).
import postgres from "postgres";

const [slug, opcao] = process.argv.slice(2);
const { ORIGEM_DATABASE_URL, DATABASE_ADMIN_URL } = process.env;
if (!slug || !ORIGEM_DATABASE_URL || !DATABASE_ADMIN_URL || (opcao && opcao !== "--simular")) {
  console.error("Uso: ORIGEM_DATABASE_URL=... DATABASE_ADMIN_URL=... npm run importar-prefichas -- <slug> [--simular]");
  process.exit(1);
}
const origem = postgres(ORIGEM_DATABASE_URL, { max: 1 });
const destino = postgres(DATABASE_ADMIN_URL, { max: 1 });
const SIMULACAO = Symbol("simulacao");
const resumo = { fichas: 0, jaImportadas: 0, historico: 0, nucleos: 0, edicoes: 0, participacoes: 0 };
// colunas que viram campos próprios, ou que não devem ser copiadas
const FORA = new Set(["id","created_at","entrada_fila_em","status","modalidade","nome_completo","data_nascimento","telefone","email",
  "cidade","uf","recusas_seguidas","termos_aceitos","ip_origem","participante_id","atualizado_em","atualizado_por","cidade_chave","bairro_chave"]);

try {
  await origem.begin("isolation level repeatable read read only", (de) => destino.begin(async (para) => {
    const [camp] = await para`select id from app.acampamento where slug = ${slug} for update`;
    if (!camp) throw new Error(`Acampamento "${slug}" não existe. Crie antes com criar-acampamento.`);

    for (const m of await de`select * from modalidades`) {
      await para`insert into app.modalidade (acampamento_id, valor, rotulo, regra, idade_min, idade_max, ordem, ativa, sexo)
        values (${camp.id}, ${m.valor}, ${m.rotulo}, ${m.regra}, ${m.idade_min}, ${m.idade_max}, ${m.ordem},
                ${m.ativa && m.regra !== "casais"}, ${m.sexo ?? null})
        on conflict (acampamento_id, valor) do update set rotulo = excluded.rotulo, regra = excluded.regra,
          idade_min = excluded.idade_min, idade_max = excluded.idade_max, ordem = excluded.ordem, ativa = excluded.ativa, sexo = excluded.sexo`;
    }

    const [marca] = await de`select dados from marca`;
    if (marca?.dados?.termos?.length)
      await para`update app.acampamento set termos = ${para.json(marca.dados.termos.map((t) => t.replaceAll("**", "")))} where id = ${camp.id}`;
    if (Number.isInteger(marca?.dados?.recusasParaFimDaFila))
      await para`update app.acampamento set recusas_para_fim = ${marca.dados.recusasParaFimDaFila} where id = ${camp.id}`;

    // núcleos e suas áreas (os responsáveis são vinculados depois, pela tela)
    const areas = await de`select a.uf, a.cidade, a.bairro, n.nome from nucleos n left join nucleo_areas a on a.nucleo_id = n.id order by n.id`;
    for (const nome of new Set(areas.map((a) => a.nome))) {
      const [n] = await para`insert into app.nucleo (acampamento_id, nome) values (${camp.id}, ${nome})
        on conflict (acampamento_id, nome) do nothing returning id`;
      if (!n) continue;
      for (const a of areas.filter((x) => x.nome === nome && x.uf))
        await para`insert into app.nucleo_area (acampamento_id, nucleo_id, uf, cidade, bairro) values (${camp.id}, ${n.id}, ${a.uf}, ${a.cidade}, ${a.bairro})`;
      resumo.nucleos++;
    }

    // datas como texto: preserva os microssegundos, que desempatam a fila
    const fichas = await de`select to_jsonb(p) as tudo, p.created_at::text as criado, p.entrada_fila_em::text as entrada,
      p.data_nascimento::text as nascimento from pre_fichas p order by p.entrada_fila_em, p.id`;
    const novas = new Map();
    for (const { tudo: f, criado, entrada, nascimento } of fichas) {
      const dados = Object.fromEntries(Object.entries(f)
        .filter(([k, v]) => !FORA.has(k) && v !== null)
        .map(([k, v]) => [k, v === true ? "sim" : v === false ? "nao" : v]));
      const [n] = await para`insert into app.pre_ficha
        (acampamento_id, origem_id, criado_em, entrada_fila_em, status, recusas_seguidas, modalidade, nome_completo,
         data_nascimento, telefone, email, cidade, uf, dados, termos_aceitos)
        values (${camp.id}, ${f.id}, ${criado}::text::timestamptz, ${entrada}::text::timestamptz, ${f.status}, ${f.recusas_seguidas},
          ${f.modalidade}, ${f.nome_completo}, ${nascimento}::text::date, ${f.telefone}, ${f.email}, ${f.cidade}, ${f.uf},
          ${para.json(dados)}, ${para.json(f.termos_aceitos)})
        on conflict (acampamento_id, origem_id) do nothing returning id`;
      if (n) { novas.set(String(f.id), n.id); resumo.fichas++; } else resumo.jaImportadas++;
    }

    const historico = await de`select h.pre_ficha_id, h.criado_em::text as em, h.tipo, h.observacao, h.status_anterior,
      h.status_novo, u.nome as autor from pre_fichas_historico h left join usuarios u on u.id = h.usuario_id
      where h.tipo <> 'inscricao' order by h.criado_em, h.id`;
    for (const h of historico) {
      const id = novas.get(String(h.pre_ficha_id));
      if (!id) continue;
      const mudanca = h.status_novo ? `${h.status_anterior ?? ""} → ${h.status_novo}` : "";
      await para`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, em, tipo, texto, autor)
        values (${camp.id}, ${id}, ${h.em}::text::timestamptz, ${h.tipo}, ${[mudanca, h.observacao].filter(Boolean).join(": ") || null}, ${h.autor})`;
      resumo.historico++;
    }

    // edições antigas entram encerradas se já terminaram; as demais ficam abertas
    for (const e of await de`select id, numero, modalidade, data_inicio::text as inicio, data_fim::text as fim,
        coalesce(data_fim, data_inicio) < current_date as passou from acampamentos order by numero`) {
      const [n] = await para`insert into app.edicao (acampamento_id, modalidade, numero, data_inicio, data_fim, encerrada_em)
        values (${camp.id}, ${e.modalidade}, ${e.numero}, ${e.inicio}::text::date, ${e.fim}::text::date, ${e.passou === false ? null : new Date()})
        on conflict (acampamento_id, modalidade, numero) do nothing returning id`;
      if (!n) continue;
      resumo.edicoes++;
      for (const p of await de`select pre_ficha_id, tribo from participacoes where acampamento_id = ${e.id}`) {
        let tribo = null;
        if (p.tribo?.trim()) {
          const nome = p.tribo.trim();
          [tribo] = await para`select id from app.tribo where acampamento_id = ${camp.id} and lower(nome) = lower(${nome})`;
          tribo ??= (await para`insert into app.tribo (acampamento_id, nome, cor) values (${camp.id}, ${nome}, '#888888') returning id`)[0];
        }
        const r = await para`insert into app.participacao (acampamento_id, edicao_id, pre_ficha_id, tribo_id)
          select ${camp.id}, ${n.id}, f.id, ${tribo?.id ?? null} from app.pre_ficha f
          where f.acampamento_id = ${camp.id} and f.origem_id = ${p.pre_ficha_id} on conflict do nothing`;
        resumo.participacoes += r.count;
      }
    }

    // conferência: a ordem das fichas importadas tem de ser a mesma nas duas filas
    const antes = (await de`select modalidade, id from fila_espera order by modalidade collate "C", posicao`).map((r) => `${r.modalidade}:${r.id}`);
    const depois = (await para`select modalidade, origem_id as id from app.pre_ficha where acampamento_id = ${camp.id}
      and origem_id is not null and status in ('aguardando','em_contato')
      order by modalidade collate "C", entrada_fila_em, id`).map((r) => `${r.modalidade}:${r.id}`);
    // fichas já importadas podem ter mudado no sistema novo; só se compara numa importação completa
    if (!resumo.jaImportadas && antes.join() !== depois.join()) throw new Error("A ordem da fila não confere. Nada foi gravado.");
    resumo.ordemConferida = resumo.jaImportadas ? "não (já havia fichas importadas)" : `sim (${antes.length} na fila)`;
    if (opcao) throw SIMULACAO;
  }));
  console.log("Importação concluída:", resumo);
} catch (e) {
  if (e !== SIMULACAO) { console.error("Falhou:", e.message); process.exitCode = 1; }
  else console.log("SIMULAÇÃO (nada foi gravado):", resumo);
} finally {
  await origem.end(); await destino.end();
}
