"use client";
import { useActionState } from "react";
import { PreencherPorCep } from "../../cep";
import { CAMPOS, type Modalidade } from "@/lib/prefichas.mjs";
import { enviar, type Estado } from "./acoes";

export function Formulario({ slug, modalidades, termos }: { slug: string; modalidades: Modalidade[]; termos: string[] }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(enviar.bind(null, slug), { vez: 0 });
  if (e.ok) return (<>
    <p><strong>Pré-ficha enviada!</strong> Você está na lista de espera e a coordenação entrará em contato.</p>
    {e.link && <p><a href={e.link}>Acompanhar minha posição</a><br /><strong>Salve este link agora</strong> (nos favoritos ou enviando para você). Ele não será mostrado de novo e dá acesso aos seus dados: não compartilhe.</p>}
  </>);
  const v = e.valores ?? {};
  return (
    <form key={e.vez} className="col" action={acao}>
      {CAMPOS.map(([nome, rotulo, tipo, obrig]) => {
        const opcoes = tipo === "modalidade" ? modalidades.map((m) => [m.valor, m.rotulo] as [string, string])
          : tipo === "simnao" ? [["sim", "Sim"], ["nao", "Não"]] as [string, string][]
          : Array.isArray(tipo) ? tipo : null;
        const comum = { name: nome, defaultValue: v[nome] ?? "", required: obrig };
        return (
          <label key={nome}>{rotulo}{obrig ? " *" : ""}
            {opcoes ? <select {...comum}><option value="">Selecione</option>{opcoes.map(([x, r]) => <option key={x} value={x}>{r}</option>)}</select>
              : tipo === "longo" ? <textarea {...comum} rows={3} maxLength={2000} />
              : <input {...comum} type={tipo as string} maxLength={200} />}
            {e.erros?.[nome] && <span className="erro">{e.erros[nome]}</span>}
          </label>
        );
      })}
      <PreencherPorCep />
      {termos.map((t, i) => (
        <label key={i} className="termo"><input type="checkbox" name={`aceite_${i}`} defaultChecked={v[`aceite_${i}`] === "on"} required /> {t}</label>
      ))}
      <input name="website" className="isca" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {e.aviso && <p className="erro">{e.aviso}</p>}
      <button disabled={enviando}>{enviando ? "Enviando…" : "Enviar pré-ficha"}</button>
    </form>
  );
}
