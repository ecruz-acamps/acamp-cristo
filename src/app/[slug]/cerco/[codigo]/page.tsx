import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { HORAS, faixa, comprovante } from "@/lib/cerco.mjs";
import { inscrever } from "./acoes";

const MENSAGENS: Record<string, string> = {
  lotado: "Esse horário acabou de lotar. Escolha outro.", fechado: "As inscrições estão encerradas.",
  invalido: "Escolha seu nome e um horário.", muitas: "Muitas tentativas. Aguarde um pouco.",
};
type Dados = { acampamento: string; edicao: string; aberto: boolean; max: number; servos: { id: string; nome: string; setor: string; hora: number | null }[] };

export default async function Cerco({ params, searchParams }: {
  params: Promise<{ slug: string; codigo: string }>; searchParams: Promise<{ r?: string; s?: string }>;
}) {
  const { slug, codigo } = await params;
  const { r, s } = await searchParams;
  const [linha] = await db()`select app.cerco_ver(${slug}, ${codigo}) as d`;
  const d = linha.d as Dados | null;
  if (!d) notFound();
  const ocupadas = (h: number) => d.servos.filter((x) => x.hora === h).length;
  const eu = d.servos.find((x) => x.id === s);
  const texto = eu && eu.hora != null ? comprovante({ edicao: d.edicao, nome: eu.nome, setor: eu.setor, hora: eu.hora }) : "";
  return (<>
    <h1>Cerco de Jericó</h1>
    <p>{d.acampamento} · {d.edicao}</p>
    {r === "ok" && eu && eu.hora != null && (<p><strong>Inscrição feita: {eu.nome}, {faixa(eu.hora)}.</strong>{" "}
      <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">Enviar comprovante no WhatsApp</a></p>)}
    {r && MENSAGENS[r] && <p className="erro">{MENSAGENS[r]}</p>}
    {d.aberto ? (
      <form className="col" action={inscrever.bind(null, slug, codigo)}>
        <label>Seu nome<select name="servo" required defaultValue=""><option value="" disabled>Escolha</option>
          {d.servos.map((x) => <option key={x.id} value={x.id}>{x.nome} · {x.setor}{x.hora != null ? ` (${faixa(x.hora)})` : ""}</option>)}</select></label>
        <label>Horário<select name="hora" required defaultValue=""><option value="" disabled>Escolha</option>
          {HORAS.map((h) => <option key={h} value={h} disabled={ocupadas(h) >= d.max}>{faixa(h)} · {ocupadas(h) >= d.max ? "lotado" : `${d.max - ocupadas(h)} vagas`}</option>)}</select></label>
        <button>Confirmar horário</button>
      </form>
    ) : <p>As inscrições estão fechadas no momento.</p>}
  </>);
}
