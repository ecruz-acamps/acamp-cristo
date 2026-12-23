// Inscrição na modalidade Casais (conferência do cônjuge) e certidão de casamento.
export const CERTIDAO_MAX = 4 * 1024 * 1024;

/** O tipo sai do conteúdo do arquivo, não do nome que veio do navegador. */
export function tipoCertidao(b) {
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  return null;
}

const ativos = ["aguardando", "em_contato", "confirmado"];

/** Devolve {} quando está tudo certo; senão os erros e se a falha foi o cônjuge (conta no limite de tentativas). */
export async function conferirCasal(tx, { cpf, conjugeCpf }) {
  const [r] = await tx`select casais_exige_campista as campista, casais_exige_senior as senior from app.acampamento`;
  if (r.senior && !(await tx`select app.ja_fez(${cpf}, true) as ok`)[0].ok)
    return { erros: { modalidade: "Para a modalidade Casais é preciso já ter feito o Sênior." } };
  const [dup] = await tx`select 1 from app.pre_ficha where modalidade = 'casais' and status in ${tx(ativos)}
    and dados->>'cpf' = ${conjugeCpf} and dados->>'conjuge_cpf' = ${cpf}`;
  if (dup) return { erros: { modalidade: "Seu cônjuge já fez a inscrição de casais com o seu CPF. Não é preciso se inscrever de novo." } };
  // a mesma resposta para "não existe" e "não atende": o formulário não revela quem é campista
  if ((r.campista || r.senior) && !(await tx`select app.ja_fez(${conjugeCpf}, ${r.senior}) as ok`)[0].ok)
    return { falhaConjuge: true, erros: { conjuge_cpf: `Não foi possível confirmar o seu cônjuge. Ele(a) precisa já ser campista cadastrado(a)${r.senior ? " e ter feito o Sênior" : ""}. Confira o CPF ou fale com a coordenação.` } };
  return { erros: {} };
}

/** Liga a ficha nova à do cônjuge (a mais recente com o CPF informado); o banco cria a preferência, se couber. */
export async function vincularPorCpf(tx, id, conjugeCpf) {
  const [c] = await tx`select id from app.pre_ficha where id <> ${id} and conjuge_id is null and dados->>'cpf' = ${conjugeCpf} order by criado_em desc limit 1`;
  if (c) await vincular(tx, id, c.id);
  return !!c;
}

export async function vincular(tx, a, b) {
  await tx`update app.pre_ficha set conjuge_id = null where conjuge_id in (${a}, ${b}) and id not in (${a}, ${b})`;
  await tx`update app.pre_ficha set conjuge_id = ${b} where id = ${a}`;
  await tx`update app.pre_ficha set conjuge_id = ${a} where id = ${b}`;
}
