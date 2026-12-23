import { PreencherPorCep } from "../cep";
import { STATUS } from "@/lib/prefichas.mjs";

type Acao = (dados: FormData) => Promise<void>;
const CAMPOS: [string, string, boolean][] = [["telefone", "Telefone com DDD", true], ["email", "E-mail", true], ["cep", "CEP", true],
  ["logradouro", "Rua", false], ["numero", "Número", false], ["complemento", "Complemento", false], ["bairro", "Bairro", false],
  ["cidade", "Cidade", true], ["uf", "UF", true]];

/** Situação na fila, contato e desistência. */
export function Situacao({ f, r, salvar, desistir }: { f: Record<string, any>; r?: string; salvar: Acao; desistir: Acao }) {
  const naFila = f.status === "aguardando" || f.status === "em_contato";
  return (<>
    <h2>{f.nome}</h2>
    <p>{f.modalidade} · {(STATUS as Record<string, string>)[f.status]}{f.posicao ? <> · <strong>posição {f.posicao} na fila</strong></> : null}</p>
    {(naFila || f.status === "confirmado") && (<>
      <h2>Seus dados de contato</h2>
      <form className="col" action={salvar}>
        {CAMPOS.map(([k, rotulo, obrig]) => <label key={k}>{rotulo}<input name={k} defaultValue={f[k] ?? ""} required={obrig} maxLength={200} /></label>)}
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
