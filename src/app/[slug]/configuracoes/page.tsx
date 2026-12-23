import { TIPOS } from "@/lib/servir.mjs";
import Link from "next/link";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { acao } from "./acoes";

const Tipo = ({ v }: { v: string }) => <input type="hidden" name="acao" value={v} />;
const protegidos = ["LÍDERES", "EVANGELIZAÇÃO", "CONDUÇÃO/PREGADOR"];

export default async function Configuracoes({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; erro?: string }>;
}) {
  const { slug } = await params;
  const { ok, erro } = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    perguntas: await tx`select id, ordem, titulo, tipo, obrigatoria, opcoes, permite_outra, ativa from app.pergunta_servir order by ativa desc, ordem, titulo`,
    camp: (await tx`select nome, termos, termos_ficha, recusas_para_fim from app.acampamento`)[0],
    modalidades: await tx`select valor, rotulo, idade_min, idade_max, ordem, ativa, sexo, regra from app.modalidade order by ordem, rotulo`,
    tribos: await tx`select id, nome, cor, ativa from app.tribo order by nome`,
    setores: await tx`select id, nome, ordem from app.setor order by ordem, nome`,
  }));
  const enviar = acao.bind(null, slug);
  const sexo = (v?: string | null) => (<select name="sexo" defaultValue={v ?? ""} aria-label="Sexo">
    <option value="">Todos</option><option value="masculino">Só homens</option><option value="feminino">Só mulheres</option></select>);
  return (<>
    <p><Link href={`/${slug}`}>← {d.camp.nome}</Link></p>
    <h1>Configurações</h1>
    {ok && <p><strong>Salvo.</strong></p>}
    {erro && <p className="erro">Não foi possível salvar. Confira os campos; nomes não podem repetir e o que já está em uso não pode ser apagado.</p>}

    <h2>Geral</h2>
    <form className="col" action={enviar}><Tipo v="geral" />
      <label>Nome do acampamento<input name="nome" defaultValue={d.camp.nome} required maxLength={120} /></label>
      <label>Recusas seguidas para ir ao fim da fila<input name="recusas" type="number" min={1} max={20} required defaultValue={d.camp.recusas_para_fim} /></label>
      <button>Salvar</button></form>

    <h2>Termos da inscrição</h2>
    <p>Separe cada termo com uma linha em branco. Quem se inscreve precisa aceitar todos. Inscrições antigas guardam o texto que aceitaram.</p>
    <form action={enviar}><Tipo v="termos" />
      <textarea name="termos" rows={14} required style={{ width: "100%", boxSizing: "border-box" }} defaultValue={(d.camp.termos as string[]).join("\n\n")} />
      <button>Salvar termos</button></form>
    <h2>Termos da ficha online</h2>
    <p><small>Um parágrafo por termo, separados por linha em branco. Cada um pede um “Li e concordo”.</small></p>
    <form action={enviar}><Tipo v="termos_ficha" />
      <textarea name="termos" rows={10} required style={{ width: "100%", boxSizing: "border-box" }} defaultValue={(d.camp.termos_ficha as string[]).join("\n\n")} />
      <button>Salvar termos da ficha</button></form>

    <h2>Perguntas da inscrição de servos</h2>
    <p><small>Nome, CPF, celular, casamento e disponibilidade são sempre perguntados. Nas perguntas de escolha, uma opção por linha.</small></p>
    {[...d.perguntas, null].map((q) => (
      <details key={q?.id ?? "nova"}><summary>{q ? `${q.ordem}. ${q.titulo}${q.ativa ? "" : " (desativada)"}` : "Nova pergunta"}</summary>
        <form className="col" action={enviar}><Tipo v="pergunta" /><input type="hidden" name="id" value={q?.id ?? ""} />
          <label>Pergunta<input name="titulo" required maxLength={200} defaultValue={q?.titulo ?? ""} /></label>
          <label>Tipo<select name="tipo" defaultValue={q?.tipo ?? "TEXTO_CURTO"}>{Object.entries(TIPOS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></label>
          <label>Ordem<input name="ordem" inputMode="numeric" defaultValue={q?.ordem ?? 100} /></label>
          <label>Opções<textarea name="opcoes" rows={4} defaultValue={((q?.opcoes as string[]) ?? []).join("\n")} /></label>
          <label className="termo"><input type="checkbox" name="obrigatoria" value="1" defaultChecked={q?.obrigatoria} /> Obrigatória</label>
          <label className="termo"><input type="checkbox" name="permiteOutra" value="1" defaultChecked={q?.permite_outra} /> Permitir “Outra”</label>
          <label className="termo"><input type="checkbox" name="ativa" value="1" defaultChecked={q?.ativa ?? true} /> Ativa</label>
          <button>Salvar pergunta</button></form></details>))}
    <h2>Modalidades</h2>
    <p><small>Ordem das colunas: nome, idade mínima, idade máxima, posição na lista, sexo.</small></p>
    {d.modalidades.map((m) => (
      <form key={m.valor} action={enviar}><Tipo v="modalidade" /><input type="hidden" name="valor" value={m.valor} />
        <input name="rotulo" defaultValue={m.rotulo} required maxLength={40} size={10} aria-label="Nome" />{" "}
        <input name="min" type="number" min={0} max={200} defaultValue={m.idade_min} required aria-label="Idade mínima" />{" "}
        <input name="max" type="number" min={0} max={200} defaultValue={m.idade_max} required aria-label="Idade máxima" />{" "}
        <input name="ordem" type="number" min={0} max={999} defaultValue={m.ordem} aria-label="Posição" />{" "}
        {sexo(m.sexo)} <label style={{ display: "inline" }}><input type="checkbox" name="ativa" defaultChecked={m.ativa} /> aberta</label>{" "}
        <button>Salvar</button></form>
    ))}
    <form action={enviar}><Tipo v="novamodalidade" />
      <input name="rotulo" placeholder="Nova modalidade" required maxLength={40} size={16} />{" "}
      <input name="min" type="number" min={0} max={200} placeholder="Mín." required />{" "}
      <input name="max" type="number" min={0} max={200} placeholder="Máx." required />{" "}
      {sexo()} <button>Incluir</button></form>

    <h2>Tribos</h2>
    <p><small>Tribo inativa fica fora do sorteio.</small></p>
    {d.tribos.map((t) => (
      <div key={t.id}>
        <form action={enviar} style={{ display: "inline" }}><Tipo v="tribo" /><input type="hidden" name="id" value={t.id} />
          <input name="nome" defaultValue={t.nome} required maxLength={40} aria-label="Nome" />{" "}
          <input name="cor" type="color" defaultValue={t.cor} aria-label="Cor" />{" "}
          <label style={{ display: "inline" }}><input type="checkbox" name="ativa" defaultChecked={t.ativa} /> ativa</label>{" "}
          <button>Salvar</button></form>{" "}
        <form action={enviar} style={{ display: "inline" }}><Tipo v="apagartribo" /><input type="hidden" name="id" value={t.id} /><button>Apagar</button></form>
      </div>
    ))}
    <form action={enviar}><Tipo v="novatribo" /><input name="nome" placeholder="Nova tribo" required maxLength={40} />{" "}
      <input name="cor" type="color" defaultValue="#e02020" aria-label="Cor" /> <button>Incluir</button></form>

    <h2>Setores</h2>
    <p><small>Líderes, Evangelização e Condução/Pregador têm regras próprias e não podem ser renomeados nem apagados.</small></p>
    {d.setores.map((s) => {
      const fixo = protegidos.includes(s.nome);
      return (<div key={s.id}>
        <form action={enviar} style={{ display: "inline" }}><Tipo v="setor" /><input type="hidden" name="id" value={s.id} />
          <input name="nome" defaultValue={s.nome} required disabled={fixo} maxLength={80} aria-label="Nome" />{" "}
          <input name="ordem" type="number" min={0} max={999} defaultValue={s.ordem} required aria-label="Posição" />{" "}
          <button>Salvar</button></form>{" "}
        {!fixo && <form action={enviar} style={{ display: "inline" }}><Tipo v="apagarsetor" /><input type="hidden" name="id" value={s.id} /><button>Apagar</button></form>}
      </div>);
    })}
    <form action={enviar}><Tipo v="novosetor" /><input name="nome" placeholder="Novo setor" required maxLength={80} /> <button>Incluir</button></form>
  </>);
}
