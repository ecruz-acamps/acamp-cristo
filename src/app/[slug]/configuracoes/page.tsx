import { TIPOS } from "@/lib/servir.mjs";
import { PixWhatsapp, carregarPix } from "./pix";
import Link from "next/link";
import { contaDaSessao, exigirAcesso } from "@/lib/auth";
import { adminDoServidor, situacao } from "@/lib/atualizacao";
import { Atualizar } from "./atualizar";
import { AltaDisponibilidade } from "./alta-disponibilidade";
import { situacaoHa } from "@/lib/alta-disponibilidade";
import { noContexto } from "@/lib/db";
import { acao } from "./acoes";
import { acaoCartao, acaoMarca } from "./marca-acoes";
import { CARTAO_PADRAO } from "@/lib/cartao.mjs";
import { LogoCampo } from "./logo-campo";
import { PADRAO } from "@/lib/marca.mjs";

const Tipo = ({ v }: { v: string }) => <input type="hidden" name="acao" value={v} />;
const ABAS = [["geral", "Geral"], ["termos", "Termos"], ["perguntas", "Perguntas da inscrição"], ["modalidades", "Modalidades"], ["tribos", "Tribos"], ["setores", "Setores"], ["exportacao", "Exportação"], ["pix", "Pix e WhatsApp"], ["marca", "Logo e cores"]];
const protegidos = ["LÍDERES", "EVANGELIZAÇÃO", "CONDUÇÃO/PREGADOR"];

export default async function Configuracoes({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; erro?: string; aba?: string; aviso?: string; falha?: string }>;
}) {
  const { slug } = await params;
  const { ok, erro, aba: pedida, aviso: avisoPix, falha } = await searchParams;
  const { contaId, acampamento } = await exigirAcesso(slug, "configuracao.gerenciar");
  const d = await noContexto(contaId, acampamento.id, async (tx) => ({
    ocultas: await tx`select id, nome from app.pessoa where ocultar_export order by nome`,
    visiveis: await tx`select id, nome from app.pessoa where not ocultar_export order by nome`,
    perguntas: await tx`select id, ordem, titulo, tipo, obrigatoria, opcoes, permite_outra, ativa from app.pergunta_servir order by ativa desc, ordem, titulo`,
    camp: (await tx`select nome, termos, termos_ficha, recusas_para_fim, casais_exige_campista, casais_exige_senior, casais_exige_certidao, conta_obrigatoria, cadastro_equipe, avisos_status, preferencia_edicoes, impressao_titulo, impressao_subtitulo, impressao_direita, mensagem_cartao, cor_principal, cor_destaque, left(md5(logo), 8) as logo_versao, encode(logo_impressao, 'base64') as logo_impressao from app.acampamento`)[0],
    modalidades: await tx`select valor, rotulo, idade_min, idade_max, ordem, ativa, sexo, regra from app.modalidade order by ordem, rotulo`,
    tribos: await tx`select id, nome, cor, ativa from app.tribo order by nome`,
    setores: await tx`select id, nome, ordem from app.setor order by ordem, nome`,
  }));
  const enviar = acao.bind(null, slug);
  const abas = adminDoServidor((await contaDaSessao()).email) ? [...ABAS, ["atualizacao", "Atualização"], ["ha", "Alta disponibilidade"]] : ABAS;
  const aba = abas.find(([id]) => id === pedida)?.[0] ?? "geral";
  const salvar = "btn-primary px-4 py-2 text-sm", mini = "btn-link px-3 text-sm", perigo = "text-sm text-[var(--signal)] px-2";
  const rotulo = "block text-sm font-medium", nota = "text-sm text-[var(--ink-soft)]/80 mb-3", marca = "flex items-center gap-2 text-sm";
  const sexo = (v?: string | null) => (<select name="sexo" defaultValue={v ?? ""} aria-label="Sexo" className="input w-36">
    <option value="">Todos</option><option value="masculino">Só homens</option><option value="feminino">Só mulheres</option></select>);

  return (
    <div data-tela className="max-w-3xl">
      <h1 className="page-title mb-6">Configurações</h1>
      <nav aria-label="Seções das configurações" className="flex flex-wrap gap-x-5 gap-y-1 mb-6 text-sm border-b border-[var(--line)]">
        {abas.map(([id, nome]) => (
          <Link key={id} href={`/${slug}/configuracoes?aba=${id}`} aria-current={id === aba ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-1 pb-2 ${id === aba ? "border-[var(--sky)] font-medium text-[var(--ink)]" : "border-transparent text-[var(--ink-soft)]/70 hover:text-[var(--ink)]"}`}>
            {nome}
          </Link>
        ))}
      </nav>
      {ok && <p role="status" className="mb-4 rounded-lg border border-green-600/40 bg-green-600/10 px-4 py-2 text-sm text-green-800">✓ Salvo.</p>}
      {erro && <p role="alert" className="card p-3 mb-4 text-sm text-[var(--signal)]">Não foi possível salvar. Confira os campos; nomes não podem repetir e o que já está em uso não pode ser apagado.</p>}

      {aba === "pix" && <PixWhatsapp slug={slug} c={await noContexto(contaId, acampamento.id, carregarPix)} aviso={avisoPix} falha={falha} />}
      {aba === "pix" && (
        <form className="card p-4 mt-4 grid gap-3 max-w-xl" action={acaoCartao.bind(null, slug)}>
          <h2 className="font-medium text-[var(--ink)]">Mensagem do cartão</h2>
          <p className={nota}>Usada nos botões Copiar e WhatsApp das fichas online. Campos: {"{acampamento} {missao} {numero} {contra_senha} {link}"}. Em branco volta ao padrão.</p>
          <textarea name="mensagem" aria-label="Mensagem do cartão" rows={11} maxLength={3000} className="input" defaultValue={d.camp.mensagem_cartao ?? CARTAO_PADRAO} />
          <button className={`${salvar} justify-self-start`}>Salvar mensagem</button>
        </form>)}

      {aba === "marca" && (<>
        {falha && <p role="alert" className="card p-3 mb-4 text-sm text-[var(--signal)]">{falha}</p>}
        <form className="card p-4 mb-4 grid gap-3 max-w-xl" action={acaoMarca.bind(null, slug)}><Tipo v="cores" />
          <h2 className="font-medium text-[var(--ink)]">Cores</h2>
          <label className={marca}><input type="color" name="principal" defaultValue={d.camp.cor_principal ?? PADRAO.principal} /> Principal (menu e títulos)</label>
          <label className={marca}><input type="color" name="destaque" defaultValue={d.camp.cor_destaque ?? PADRAO.destaque} /> Destaque (botões)</label>
          <button className={`${salvar} justify-self-start`}>Salvar cores</button>
        </form>
        {d.camp.cor_principal && <form className="mb-4" action={acaoMarca.bind(null, slug)}><Tipo v="padrao" /><button className={mini}>Voltar às cores padrão</button></form>}
        <form className="card p-4 mb-4 grid gap-3 max-w-xl" action={acaoMarca.bind(null, slug)}><Tipo v="logo" />
          <h2 className="font-medium text-[var(--ink)]">Logo</h2>
          {d.camp.logo_versao && <img src={`/${slug}/marca/logo?v=${d.camp.logo_versao}`} alt="Logo atual" className="h-20 w-auto justify-self-start" />}
          <LogoCampo />
        </form>
        {d.camp.logo_versao && <form action={acaoMarca.bind(null, slug)}><Tipo v="semlogo" /><button className={perigo}>Remover logo</button></form>}
        <form className="card p-4 my-4 grid gap-3 max-w-xl" action={acaoMarca.bind(null, slug)}><Tipo v="logoimpressao" />
          <h2 className="font-medium text-[var(--ink)]">Logo da ficha impressa</h2>
          <p className={nota}>Opcional. Sem ele, a pré-ficha impressa usa o logo acima.</p>
          {d.camp.logo_impressao && <img src={`data:image/png;base64,${d.camp.logo_impressao}`} alt="Logo da impressão atual" className="h-20 w-auto justify-self-start" />}
          <LogoCampo />
        </form>
        {d.camp.logo_impressao && <form action={acaoMarca.bind(null, slug)}><Tipo v="semlogoimpressao" /><button className={perigo}>Remover logo da impressão</button></form>}
      </>)}

      {aba === "geral" && (
        <form className="card p-4 grid gap-3 max-w-xl" action={enviar}><Tipo v="geral" />
          <label className={rotulo}>Nome do acampamento<input className="input mt-1" name="nome" defaultValue={d.camp.nome} required maxLength={120} /></label>
          <label className={rotulo}>Recusas seguidas para ir ao fim da fila<input className="input mt-1 w-32" name="recusas" type="number" min={1} max={20} required defaultValue={d.camp.recusas_para_fim} /></label>
          <label className={rotulo}>Preferência do cônjuge: quantas edições seguintes vale (0 desliga)<input className="input mt-1 w-32" name="preferencia" type="number" min={0} max={10} required defaultValue={d.camp.preferencia_edicoes} /></label>
          <label className={marca}><input type="checkbox" name="conta_obrigatoria" defaultChecked={d.camp.conta_obrigatoria} /> Exigir conta do participante para fazer a pré-ficha</label>
          <label className={marca}><input type="checkbox" name="cadastro_equipe" defaultChecked={d.camp.cadastro_equipe} /> Deixar a equipe se cadastrar sozinha (um administrador libera depois; precisa de e-mail configurado)</label>
          <label className={marca}><input type="checkbox" name="avisos_status" defaultChecked={d.camp.avisos_status} /> Avisar no celular o participante quando a situação da pré-ficha mudar (precisa de HTTPS)</label>
          <fieldset className="grid gap-1"><legend className="text-sm font-medium mb-1">Inscrição de Casais</legend>
            <label className={marca}><input type="checkbox" name="campista" defaultChecked={d.camp.casais_exige_campista} /> O cônjuge precisa já ser campista</label>
            <label className={marca}><input type="checkbox" name="senior" defaultChecked={d.camp.casais_exige_senior} /> Os dois precisam ter feito o Sênior</label>
            <label className={marca}><input type="checkbox" name="certidao" defaultChecked={d.camp.casais_exige_certidao} /> Exige certidão de casamento religioso</label>
          </fieldset>
          <fieldset className="grid gap-2"><legend className="text-sm font-medium mb-1">Cabeçalho da pré-ficha impressa (em branco usa o nome do acampamento)</legend>
            <label className={rotulo}>Título<input className="input mt-1" name="impressao_titulo" maxLength={80} placeholder="Ficha de pré-inscrição" defaultValue={d.camp.impressao_titulo ?? ""} /></label>
            <label className={rotulo}>Linha acima do título<input className="input mt-1" name="impressao_subtitulo" maxLength={120} defaultValue={d.camp.impressao_subtitulo ?? ""} /></label>
            <label className={rotulo}>Texto à direita<input className="input mt-1" name="impressao_direita" maxLength={120} defaultValue={d.camp.impressao_direita ?? ""} /></label>
          </fieldset>
          <button className={`${salvar} justify-self-start`}>Salvar</button>
        </form>
      )}

      {aba === "termos" && (<>
        <form className="card p-4 mb-4" action={enviar}><Tipo v="termos" />
          <h2 className="font-medium text-[var(--ink)] mb-1">Termos da inscrição</h2>
          <p className={nota}>Separe cada termo com uma linha em branco. Quem se inscreve precisa aceitar todos. Inscrições antigas guardam o texto que aceitaram.</p>
          <textarea name="termos" aria-label="Termos da inscrição" rows={14} required className="input mb-3" defaultValue={(d.camp.termos as string[]).join("\n\n")} />
          <button className={salvar}>Salvar termos</button>
        </form>
        <form className="card p-4" action={enviar}><Tipo v="termos_ficha" />
          <h2 className="font-medium text-[var(--ink)] mb-1">Termos da ficha online</h2>
          <p className={nota}>Um parágrafo por termo, separados por linha em branco. Cada um pede um “Li e concordo”.</p>
          <textarea name="termos" aria-label="Termos da ficha online" rows={10} required className="input mb-3" defaultValue={(d.camp.termos_ficha as string[]).join("\n\n")} />
          <button className={salvar}>Salvar termos da ficha</button>
        </form>
      </>)}

      {aba === "exportacao" && (
        <div className="card p-4">
          <p className={nota}>Pessoas desta lista não aparecem nos Excels do quadrante por setor e da escala do Cerco.</p>
          {d.ocultas.length === 0 ? <p className="text-xs mb-4">Ninguém oculto.</p> : (
            <ul className="divide-y divide-[var(--line)] mb-4">{d.ocultas.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2 text-sm"><span>{p.nome}</span>
                <form action={enviar}><Tipo v="mostrar" /><input type="hidden" name="id" value={p.id} /><button className={perigo}>Voltar a exibir</button></form></li>))}</ul>)}
          <form action={enviar} className="flex flex-wrap gap-2"><Tipo v="ocultar" />
            <select name="id" required aria-label="Pessoa a ocultar" className="input flex-1 min-w-48"><option value="">Ocultar outra pessoa…</option>
              {d.visiveis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
            <button className={salvar}>Ocultar</button></form>
        </div>
      )}

      {aba === "atualizacao" && <Atualizar slug={slug} inicial={await situacao()} />}
      {aba === "ha" && <AltaDisponibilidade slug={slug} inicial={await situacaoHa()} />}

      {aba === "perguntas" && (<>
        <p className={nota}>Nome, CPF, celular, casamento e disponibilidade são sempre perguntados. Nas perguntas de escolha, uma opção por linha.</p>
        <div className="space-y-3">
          {[...d.perguntas, null].map((q) => (
            <details key={q?.id ?? "nova"} className="card p-4">
              <summary className="cursor-pointer text-sm font-medium">{q ? `${q.ordem}. ${q.titulo}${q.ativa ? "" : " (desativada)"}` : "+ Nova pergunta"}</summary>
              <form className="mt-3 grid gap-3" action={enviar}><Tipo v="pergunta" /><input type="hidden" name="id" value={q?.id ?? ""} />
                <label className={rotulo}>Pergunta<input className="input mt-1" name="titulo" required maxLength={200} defaultValue={q?.titulo ?? ""} /></label>
                <label className={rotulo}>Tipo<select className="input mt-1" name="tipo" defaultValue={q?.tipo ?? "TEXTO_CURTO"}>{Object.entries(TIPOS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></label>
                <label className={rotulo}>Ordem<input className="input mt-1 w-32" name="ordem" inputMode="numeric" defaultValue={q?.ordem ?? 100} /></label>
                <label className={rotulo}>Opções<textarea className="input mt-1" name="opcoes" rows={4} defaultValue={((q?.opcoes as string[]) ?? []).join("\n")} /></label>
                <label className={marca}><input type="checkbox" name="obrigatoria" value="1" defaultChecked={q?.obrigatoria} /> Obrigatória</label>
                <label className={marca}><input type="checkbox" name="permiteOutra" value="1" defaultChecked={q?.permite_outra} /> Permitir “Outra”</label>
                <label className={marca}><input type="checkbox" name="ativa" value="1" defaultChecked={q?.ativa ?? true} /> Ativa</label>
                <button className={`${salvar} justify-self-start`}>Salvar pergunta</button>
              </form>
            </details>
          ))}
        </div>
      </>)}

      {aba === "modalidades" && (
        <div className="card p-4 space-y-3">
          <p className={nota}>Colunas: nome, idade mínima, idade máxima, posição na lista, sexo.</p>
          {d.modalidades.map((m) => (
            <form key={m.valor} action={enviar} className="flex flex-wrap items-center gap-2"><Tipo v="modalidade" /><input type="hidden" name="valor" value={m.valor} />
              <input className="input w-32" name="rotulo" defaultValue={m.rotulo} required maxLength={40} aria-label="Nome" />
              <input className="input w-20" name="min" type="number" min={0} max={200} defaultValue={m.idade_min} required aria-label="Idade mínima" />
              <input className="input w-20" name="max" type="number" min={0} max={200} defaultValue={m.idade_max} required aria-label="Idade máxima" />
              <input className="input w-20" name="ordem" type="number" min={0} max={999} defaultValue={m.ordem} aria-label="Posição" />
              {sexo(m.sexo)}
              <label className={marca}><input type="checkbox" name="ativa" defaultChecked={m.ativa} /> aberta</label>
              <button className={mini}>Salvar</button>
            </form>
          ))}
          <form action={enviar} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3"><Tipo v="novamodalidade" />
            <input className="input w-40" name="rotulo" placeholder="Nova modalidade" required maxLength={40} />
            <input className="input w-20" name="min" type="number" min={0} max={200} placeholder="Mín." required />
            <input className="input w-20" name="max" type="number" min={0} max={200} placeholder="Máx." required />
            {sexo()}
            <button className={salvar}>Incluir</button>
          </form>
        </div>
      )}

      {aba === "tribos" && (
        <div className="card p-4 space-y-3">
          <p className={nota}>Tribo inativa fica fora do sorteio.</p>
          {d.tribos.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-2">
              <form action={enviar} className="flex flex-wrap items-center gap-2"><Tipo v="tribo" /><input type="hidden" name="id" value={t.id} />
                <input className="input w-48" name="nome" defaultValue={t.nome} required maxLength={40} aria-label="Nome" />
                <input name="cor" type="color" defaultValue={t.cor} aria-label="Cor" />
                <label className={marca}><input type="checkbox" name="ativa" defaultChecked={t.ativa} /> ativa</label>
                <button className={mini}>Salvar</button>
              </form>
              <form action={enviar}><Tipo v="apagartribo" /><input type="hidden" name="id" value={t.id} /><button className={perigo}>Apagar</button></form>
            </div>
          ))}
          <form action={enviar} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3"><Tipo v="novatribo" />
            <input className="input w-48" name="nome" placeholder="Nova tribo" required maxLength={40} />
            <input name="cor" type="color" defaultValue="#e02020" aria-label="Cor" />
            <button className={salvar}>Incluir</button>
          </form>
        </div>
      )}

      {aba === "setores" && (
        <div className="card p-4 space-y-3">
          <p className={nota}>Líderes, Evangelização e Condução/Pregador têm regras próprias e não podem ser renomeados nem apagados.</p>
          {d.setores.map((s) => {
            const fixo = protegidos.includes(s.nome);
            return (
              <div key={s.id} className="flex flex-wrap items-center gap-2">
                <form action={enviar} className="flex flex-wrap items-center gap-2"><Tipo v="setor" /><input type="hidden" name="id" value={s.id} />
                  <input className="input w-64" name="nome" defaultValue={s.nome} required disabled={fixo} maxLength={80} aria-label="Nome" />
                  <input className="input w-20" name="ordem" type="number" min={0} max={999} defaultValue={s.ordem} required aria-label="Posição" />
                  <button className={mini}>Salvar</button>
                </form>
                {!fixo && <form action={enviar}><Tipo v="apagarsetor" /><input type="hidden" name="id" value={s.id} /><button className={perigo}>Apagar</button></form>}
              </div>
            );
          })}
          <form action={enviar} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3"><Tipo v="novosetor" />
            <input className="input w-64" name="nome" placeholder="Novo setor" required maxLength={80} />
            <button className={salvar}>Incluir</button>
          </form>
        </div>
      )}
    </div>
  );
}
