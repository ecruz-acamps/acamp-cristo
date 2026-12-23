import { PreencherPorCep } from "../../../cep";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { resumo } from "@/lib/link";
import { digitos, STATUS } from "@/lib/prefichas.mjs";

export const metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function Acompanhar({ params, searchParams }: {
  params: Promise<{ slug: string; token: string }>; searchParams: Promise<{ r?: string }>;
}) {
  const { slug, token } = await params;
  const { r } = await searchParams;
  const [f] = await db()`select * from app.acomp_ver(${slug}, ${resumo(token)})`;
  if (!f) notFound();
  const aqui = `/${slug}/acompanhar/${token}`;

  async function salvar(dados: FormData) {
    "use server";
    const t = (k: string) => String(dados.get(k) ?? "").trim().slice(0, 200);
    const email = t("email").toLowerCase(), uf = t("uf").toUpperCase(), cidade = t("cidade"), telefone = t("telefone"), cep = digitos(t("cep"));
    const valido = digitos(telefone).length >= 10 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && cidade && /^[A-Z]{2}$/.test(uf) && cep.length === 8;
    const [x] = valido ? await db()`select app.acomp_atualizar(${slug}, ${resumo(token)}, ${telefone}, ${email}, ${cidade}, ${uf},
      ${db().json({ cep, logradouro: t("logradouro"), numero: t("numero"), complemento: t("complemento"), bairro: t("bairro") })}) as ok` : [];
    redirect(`${aqui}?r=${x?.ok ? "salvo" : "erro"}`);
  }
  async function desistir(dados: FormData) {
    "use server";
    if (dados.get("confirmo") === "on") await db()`select app.acomp_desistir(${slug}, ${resumo(token)})`;
    redirect(aqui);
  }

  const naFila = f.status === "aguardando" || f.status === "em_contato";
  const campos: [string, string, boolean][] = [["telefone", "Telefone com DDD", true], ["email", "E-mail", true], ["cep", "CEP", true],
    ["logradouro", "Rua", false], ["numero", "Número", false], ["complemento", "Complemento", false], ["bairro", "Bairro", false],
    ["cidade", "Cidade", true], ["uf", "UF", true]];
  return (<>
    <h1>{f.acampamento}</h1>
    <h2>{f.nome}</h2>
    <p>{f.modalidade} · {STATUS[f.status]}{f.posicao ? <> · <strong>posição {f.posicao} na fila</strong></> : null}</p>
    {(naFila || f.status === "confirmado") && (<>
      <h2>Seus dados de contato</h2>
      <form className="col" action={salvar}>
        {campos.map(([k, rotulo, obrig]) => <label key={k}>{rotulo}<input name={k} defaultValue={f[k] ?? ""} required={obrig} maxLength={200} /></label>)}
        <PreencherPorCep />
        <button>Salvar</button>
        {r === "salvo" && <span>Dados atualizados.</span>}
        {r === "erro" && <span className="erro">Confira telefone, e-mail, CEP, cidade e UF.</span>}
      </form>
    </>)}
    {naFila && (<>
      <h2>Desistir da fila</h2>
      <form className="col" action={desistir}>
        <label className="termo"><input type="checkbox" name="confirmo" required /> Quero sair da lista de espera.</label>
        <button>Desistir</button>
      </form>
    </>)}
  </>);
}
