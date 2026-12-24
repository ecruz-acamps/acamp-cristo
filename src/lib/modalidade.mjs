import { compativel, idadeEm } from "./prefichas.mjs";

/** Modalidades ativas que cabem na pessoa pela idade, estado civil e sexo. Casais fica de fora: exige conferir o cônjuge. */
export const cabemPara = (modalidades, f) => modalidades.filter((m) => m.regra !== "casais" && (!m.sexo || m.sexo === f.sexo)
  && compativel(m, idadeEm(f.nascimento), f.estado_civil));

/** Fichas com "revisar" numa observação que ainda não passaram por revisão de modalidade. */
export const paraRevisar = (tx) => tx`select f.id::text, f.nome_completo as nome, f.data_nascimento::text as nascimento, f.modalidade,
    f.cidade, f.uf, f.dados->>'estado_civil' as estado_civil, f.dados->>'sexo' as sexo,
    string_agg(h.texto, ' · ' order by h.id) as observacao
  from app.pre_ficha f join app.pre_ficha_historico h on h.pre_ficha_id = f.id and h.tipo = 'observacao' and h.texto ~* '\\mrevisar\\M'
  where not exists (select 1 from app.pre_ficha_historico r where r.pre_ficha_id = f.id and r.tipo = 'modalidade' and r.id > h.id)
  group by f.id order by f.nome_completo`;

/** Troca (ou confirma, se for a mesma) a modalidade. Devolve a mensagem de erro, ou null se deu certo. */
export async function revisarModalidade(tx, a, id, nova) {
  const [f] = await tx`select data_nascimento::text as nascimento, modalidade, dados->>'estado_civil' as estado_civil, dados->>'sexo' as sexo
    from app.pre_ficha where id = ${id} for no key update`;
  if (!f) return "Pré-ficha não encontrada.";
  const modalidades = await tx`select * from app.modalidade order by ordem`;
  const rotulo = (v) => modalidades.find((m) => m.valor === v)?.rotulo ?? v;
  const mudou = nova !== f.modalidade;
  if (mudou && modalidades.find((m) => m.valor === nova)?.regra === "casais") return "Para Casais é preciso conferir o cônjuge: a pessoa se inscreve pelo formulário.";
  if (mudou && !cabemPara(modalidades.filter((m) => m.ativa), f).some((m) => m.valor === nova)) return "Esta modalidade não é compatível com a idade, o estado civil e o sexo da pessoa.";
  if (mudou) await tx`update app.pre_ficha set modalidade = ${nova} where id = ${id}`;
  await tx`insert into app.pre_ficha_historico (acampamento_id, pre_ficha_id, tipo, texto) values (${a}, ${id}, 'modalidade',
    ${mudou ? `Modalidade revisada: de ${rotulo(f.modalidade)} para ${rotulo(nova)}.` : `Modalidade revisada: mantida (${rotulo(f.modalidade)}).`})`;
  return null;
}
