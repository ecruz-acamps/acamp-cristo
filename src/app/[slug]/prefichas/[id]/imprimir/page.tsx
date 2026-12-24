import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAcesso } from "@/lib/auth";
import { noContexto } from "@/lib/db";
import { ESTADOS_CIVIS, SEXOS, STATUS } from "@/lib/prefichas.mjs";
import { Imprimir } from "./botao";
import "./ficha.css";

const C = ({ r, c = 4, alto, children }: { r: string; c?: number; alto?: boolean; children?: React.ReactNode }) => (
  <div className="imp-campo" style={{ gridColumn: `span ${c}` }}><span className="imp-rotulo">{r}</span><span className={`imp-caixa${alto ? " alto" : ""}`}>{children}</span></div>
);
const L = ({ children }: { children: React.ReactNode }) => <div className="imp-linha">{children}</div>;
const rotulo = (lista: unknown, v: string) => (lista as [string, string][]).find(([x]) => x === v)?.[1] ?? v;
const br = (d?: string) => (d ? d.split("-").reverse().join("/") : "");

export default async function FichaImpressa({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { contaId, acampamento } = await exigirAcesso(slug, ["prefichas.ver", "prefichas.nucleo"]);
  if (!/^\d{1,18}$/.test(id)) notFound();
  const d = await noContexto(contaId, acampamento.id, async (tx) => {
    const [f] = await tx`select f.*, f.data_nascimento::text as nascimento, f.criado_em::date::text as enviada,
      extract(year from age(f.data_nascimento))::int as idade, (select posicao from app.posicoes() x where x.id = f.id) as posicao,
      (select rotulo from app.modalidade m where m.valor = f.modalidade) as modalidade_nome,
      exists (select 1 from app.foto_pre_ficha x where x.pre_ficha_id = f.id) as tem_foto from app.pre_ficha f where id = ${id}`;
    if (!f) return null;
    const [camp] = await tx`select nome, impressao_titulo, impressao_subtitulo, impressao_direita, encode(coalesce(logo_impressao, logo), 'base64') as logo from app.acampamento`;
    const [eu] = await tx`select nome from app.pessoa where conta_id = ${contaId}`;
    await tx`insert into app.auditoria (acampamento_id, conta_id, acao, detalhe)
      values (${acampamento.id}, ${contaId}, 'preficha.impressao', ${tx.json({ ficha: id })})`;
    return { f, camp, eu: eu?.nome ?? "—" };
  });
  if (!d) notFound();
  const { f, camp } = d, x = (f.dados ?? {}) as Record<string, string>;
  const sn = (v?: string) => (v === "sim" ? "Sim" : v === "nao" ? "Não" : "");
  const direita = camp.impressao_direita || camp.nome;
  const partes = /^(acampamento)\s+(.+)$/i.exec(direita);
  return (
    <div data-tela className="max-w-4xl">
      <div className="naoimprime flex gap-3 mb-4"><Imprimir /><Link href={`/${slug}/prefichas/${id}`} className="qd-btn qd-btn-ghost text-sm">← Voltar</Link></div>
      <div className="ficha-impressa">
        <header className="imp-topo">
          {camp.logo && <img className="imp-logo" src={`data:image/png;base64,${camp.logo}`} alt="" />}
          <div className="imp-centro"><p className="imp-subtitulo">{camp.impressao_subtitulo || camp.nome}</p><h1>{camp.impressao_titulo || "Ficha de pré-inscrição"}</h1></div>
          <div className="imp-dir">{partes ? <><strong>{partes[1].toUpperCase()}</strong><span>{partes[2]}</span></> : <strong>{direita}</strong>}</div>
        </header>
        {f.tem_foto && <img className="imp-foto" src={`/${slug}/prefichas/${id}/foto`} alt="" />}
        <L><C r="Nome completo" c={8}>{f.nome_completo}</C><C r="CPF">{x.cpf}</C></L>
        <L><C r="Rua e número" c={8}>{[x.logradouro, x.numero].filter(Boolean).join(", ")}</C><C r="Complemento">{x.complemento}</C></L>
        <L><C r="Bairro" c={8}>{x.bairro}</C><C r="Cidade e estado">{f.cidade ? `${f.cidade} - ${f.uf}` : ""}</C></L>
        <L><C r="Telefone">{f.telefone}</C><C r="E-mail" c={8}>{f.email}</C></L>
        {(x.instagram || x.facebook) && <L><C r="Instagram" c={6}>{x.instagram}</C><C r="Facebook" c={6}>{x.facebook}</C></L>}
        <L><C r="Data nascimento" c={3}>{br(f.nascimento)}</C><C r="Idade" c={3}>{f.idade}</C><C r="Sexo" c={3}>{rotulo(SEXOS, x.sexo)}</C><C r="Religião" c={3}>{x.religiao}</C></L>
        <L><C r="Estado civil" c={4}>{rotulo(ESTADOS_CIVIS, x.estado_civil)}</C><C r="Cônjuge é campista?" c={3}>{sn(x.conjuge_fez)}{x.conjuge_numero ? ` (${x.conjuge_numero}º)` : ""}</C>
          <C r="Nome cônjuge" c={5}>{[x.conjuge_nome, x.conjuge_cpf, x.conjuge_telefone].filter(Boolean).join(" · ")}</C></L>
        <L><C r="Paróquia que participa" c={3}>{x.paroquia}</C><C r="É batizado?" c={3}>{sn(x.batizado)}</C><C r="Fez 1ª comunhão?" c={3}>{sn(x.primeira_eucaristia)}</C><C r="É crismado?" c={3}>{sn(x.crismado)}</C></L>
        <L><C r="Participa de pastoral?" c={3}>{sn(x.participa_pastoral)}</C><C r="Se sim, qual pastoral?" c={5}>{x.pastoral_qual}</C><C r="Profissão">{x.profissao}</C></L>
        <L><C r="Como conheceu o acampamento" c={8}>{x.como_conheceu}</C><C r="Retiros que participou">{x.retiros_anteriores}</C></L>
        <L><C r="Modalidade aguardada" c={8}>{f.modalidade_nome ?? f.modalidade}</C><C r="Data de envio da ficha">{br(f.enviada)}</C></L>
        {(x.responsavel_nome || x.responsavel_telefone) && <L><C r="Responsável (menor de idade)" c={8}>{x.responsavel_nome}</C><C r="Telefone do responsável">{x.responsavel_telefone}</C></L>}
        <L><C r="Por que deseja participar" c={12} alto>{x.motivo}</C></L>
        <L><C r="Possui vício?">{sn(x.possui_vicio)}{x.vicio_qual ? ` — ${x.vicio_qual}` : ""}</C><C r="Restrições médicas" c={8}>{x.restricoes_medicas}</C></L>
        <L><C r="Situação" c={3}>{(STATUS as Record<string, string>)[f.status]}</C><C r="Posição na fila" c={3}>{f.posicao ? `${f.posicao}º` : ""}</C><C r="CEP" c={3}>{x.cep}</C></L>
        {f.termos_aceitos?.length > 0 && <div className="imp-termos"><span className="imp-rotulo">Declarações aceitas no envio</span>
          <ul>{(f.termos_aceitos as string[]).map((t, i) => <li key={i}>☑ {t}</li>)}</ul></div>}
        <footer className="imp-rodape">Ficha nº {f.id} · impressa por {d.eu} em {new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.
          Documento com dados pessoais (LGPD): use só para o acampamento e guarde ou descarte com cuidado.</footer>
      </div>
    </div>
  );
}
