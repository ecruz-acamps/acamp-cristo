"use client";
import { useActionState, useState } from "react";
import { CampoFoto } from "../../foto-campo";
import { PreencherPorCep } from "../../cep";
import { CAMPOS, type Modalidade } from "@/lib/prefichas.mjs";
import { enviar, type Estado } from "./acoes";

export function Formulario({ slug, modalidades, termos, inicial = {} }: { slug: string; modalidades: Modalidade[]; termos: string[]; inicial?: Record<string, string> }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(enviar.bind(null, slug), { vez: 0 });
  const [escolha, setEscolha] = useState({ estado_civil: inicial.estado_civil ?? "", modalidade: "" });
  const casado = ["casado", "uniao_estavel"].includes(escolha.estado_civil);
  const casais = modalidades.find((m) => m.valor === escolha.modalidade)?.regra === "casais";
  if (e.ok) return (<>
    <p><strong>Pré-ficha enviada!</strong> Você está na lista de espera e a coordenação entrará em contato.</p>
    {e.link && <p><a href={e.link}>Acompanhar minha posição</a><br /><strong>Salve este link agora</strong> (nos favoritos ou enviando para você). Ele não será mostrado de novo e dá acesso aos seus dados: não compartilhe.</p>}
  </>);
  const v = e.valores ?? inicial;
  return (
    <form key={e.vez} className="col" action={acao} onChange={(ev) => {
      const { name, value } = ev.target as unknown as HTMLInputElement;
      if (name === "estado_civil" || name === "modalidade") setEscolha((x) => ({ ...x, [name]: value }));
    }}>
      {CAMPOS.map(([nome, rotulo, tipo, obrig]) => {
        // os dados do cônjuge aparecem só para quem é casado; o CPF dele, só em Casais
        if (nome === "conjuge_cpf" ? !casais : nome.startsWith("conjuge_") && !casado) return null;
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
      {casais && (<label>Certidão de casamento religioso (PDF, JPG ou PNG, até 4 MB)
        <input type="file" name="certidao" accept="application/pdf,image/jpeg,image/png" />
        {e.erros?.certidao && <span className="erro">{e.erros.certidao}</span>}</label>)}
      <CampoFoto rotulo="Sua foto (opcional; só a equipe do acampamento vê)" erro={e.erros?.foto} />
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
