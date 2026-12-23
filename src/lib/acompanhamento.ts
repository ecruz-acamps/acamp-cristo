// O que a pessoa pode fazer com a própria pré-ficha: pelo link de acompanhamento ou pela conta.
import "server-only";
import { db } from "./db";
import { digitos } from "./prefichas.mjs";

export async function atualizarContato(slug: string, hash: string, dados: FormData) {
  const t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 200);
  const email = t("email").toLowerCase(), uf = t("uf").toUpperCase(), cidade = t("cidade"), telefone = t("telefone"), cep = digitos(t("cep"));
  const valido = digitos(telefone).length >= 10 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && cidade && /^[A-Z]{2}$/.test(uf) && cep.length === 8;
  const [x] = valido ? await db()`select app.acomp_atualizar(${slug}, ${hash}, ${telefone}, ${email}, ${cidade}, ${uf},
    ${db().json({ cep, logradouro: t("logradouro"), numero: t("numero"), complemento: t("complemento"), bairro: t("bairro") })}) as ok` : [];
  return !!x?.ok;
}
