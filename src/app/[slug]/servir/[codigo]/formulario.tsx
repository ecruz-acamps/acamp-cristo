"use client";
import { useState, useTransition } from "react";
import { OUTRA, type Pergunta } from "@/lib/servir.mjs";
import { enviar } from "./acoes";

export function Formulario({ slug, codigo, perguntas }: { slug: string; codigo: string; perguntas: Pergunta[] }) {
  const [casado, setCasado] = useState("");
  const [erro, setErro] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ok, setOk] = useState(false);
  const [ocupado, start] = useTransition();
  if (ok) return (<><h2>Inscrição enviada!</h2><p>A coordenação vai entrar em contato.</p></>);
  const msg = (k: string) => erros[k] && <span className="erro">{erros[k]}</span>;
  const texto = (k: string, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>{rotulo}<input name={k} maxLength={200} {...extra} />{msg(k)}</label>);
  const simNao = (k: string, rotulo: string, extra: React.SelectHTMLAttributes<HTMLSelectElement> = {}) => (
    <label>{rotulo}<select name={k} required {...extra}><option value="">—</option><option>Sim</option><option>Não</option></select>{msg(k)}</label>);
  return (
    // onSubmit em vez de action: o formulário não se apaga quando há erro
    <form className="col" style={{ maxWidth: "32rem" }} onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setErro(""); setErros({});
      start(async () => {
        const r = await enviar(slug, codigo, f);
        if (r.ok) { setOk(true); window.scrollTo({ top: 0 }); } else { setErro(r.erro!); setErros(r.erros ?? {}); }
      });
    }}>
      {texto("nome", "Nome completo", { required: true, maxLength: 150 })}
      {texto("cpf", "CPF", { required: true, inputMode: "numeric" })}
      {texto("celular", "Celular com DDD", { required: true, inputMode: "tel" })}
      {simNao("casado", "É casado(a)?", { value: casado, onChange: (e) => setCasado(e.target.value) })}
      {casado === "Sim" && (<>
        {texto("conjugeNome", "Nome do cônjuge", { required: true })}
        {texto("conjugeCelular", "Celular do cônjuge", { required: true, inputMode: "tel" })}
        {simNao("conjugeCampista", "O cônjuge já fez o acampamento?")}</>)}
      {perguntas.map((p) => {
        const k = `p_${p.id}`, rotulo = p.titulo + (p.obrigatoria ? " *" : "");
        if (p.tipo === "SIM_NAO") return <div key={p.id}>{simNao(k, rotulo, { required: p.obrigatoria })}</div>;
        if (p.tipo === "TEXTO_LONGO") return <label key={p.id}>{rotulo}<textarea name={k} rows={3} maxLength={2000} required={p.obrigatoria} />{msg(k)}</label>;
        if (p.tipo === "ESCOLHA_UMA" || p.tipo === "ESCOLHA_VARIAS") return (
          <fieldset key={p.id} className="col"><legend>{rotulo}</legend>
            {[...p.opcoes, ...(p.permiteOutra ? [OUTRA] : [])].map((o) => (
              <label key={o} className="termo"><input type={p.tipo === "ESCOLHA_UMA" ? "radio" : "checkbox"} name={k} value={o} /> {o === OUTRA ? "Outra" : o}</label>))}
            {p.permiteOutra && <input name={`${k}_outra`} placeholder="Se for outra, escreva aqui" maxLength={200} aria-label={`Outra: ${p.titulo}`} />}
            {msg(k)}</fieldset>);
        return <div key={p.id}>{texto(k, rotulo, { required: p.obrigatoria, type: p.tipo === "DATA" ? "date" : "text", inputMode: p.tipo === "NUMERO" ? "numeric" : undefined })}</div>;
      })}
      {simNao("disponivel", "Você pode servir nas datas informadas?")}
      <label className="termo"><input type="checkbox" name="lgpd" required /> Autorizo o uso destes dados pela organização do acampamento, somente para fins do acampamento.</label>
      {msg("lgpd")}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button disabled={ocupado}>{ocupado ? "Enviando…" : "Enviar inscrição"}</button>
    </form>
  );
}
