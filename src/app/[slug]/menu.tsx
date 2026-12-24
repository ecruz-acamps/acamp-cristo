"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { pode } from "@/lib/permissoes.mjs";
import { Faixa } from "../faixa";
import { Icon } from "../icones";

const PUBLICAS = ["inscricao", "cerco", "ficha", "servir", "minha-conta", "cadastro-equipe"];
const DENTRO: Record<string, string> = { acompanhar: "prefichas" };
// [rota, rótulo, ícone, precisa de edição, permissões]
const QUADRANTE = ["quadrante.ver", "quadrante.editar"];
const NAV: [string, string, string, boolean, string[]][] = [
  ["", "Início", "home", false, []],
  ["servos", "Quadrante de Servos", "users", true, [...QUADRANTE, "quadrante.setor"]],
  ["meu-setor", "Meu setor", "users", true, ["quadrante.setor"]],
  ["inscricoes", "Inscrição de servos", "clipboard", true, QUADRANTE],
  ["formacao", "Formação", "book", true, QUADRANTE],
  ["escala", "Cerco de Jericó", "clock", true, QUADRANTE],
  ["fichas", "Fichas (Neocampistas)", "clipboard", true, ["prefichas.ver"]],
  ["fichas-online", "Fichas online", "inbox", false, ["prefichas.editar", "prefichas.nucleo"]],
  ["comprovantes", "Comprovantes", "inbox", false, ["prefichas.editar", "prefichas.nucleo"]],
  ["tribos", "Tribos", "flag", true, ["prefichas.ver"]],
  ["evangelizacao", "Evangelização", "users", true, QUADRANTE],
  ["setores", "Por Setor", "layers", true, ["quadrante.ver", "quadrante.editar"]],
  ["cidades", "Por Cidade", "pin", true, ["quadrante.ver", "quadrante.editar"]],
  ["camisetas", "Camisetas", "users", true, ["quadrante.ver", "quadrante.editar"]],
  ["financeiro", "Financeiro", "chart", true, ["quadrante.ver", "quadrante.editar"]],
  ["registros", "Não / Desistências", "ban", true, ["quadrante.ver", "quadrante.editar"]],
  ["camisetas-neocampistas", "Camisetas neocampistas", "shirt", true, ["prefichas.ver"]],
  ["relatorio-coordenacao", "Coordenação", "crown", false, ["*"]],
  ["cruzamentos", "Cruzamentos", "users", false, ["prefichas.ver"]],
  ["nunca-serviram", "Nunca serviram", "users", false, ["prefichas.ver"]],
  ["geladeira", "Geladeira", "shield", false, ["*"]],
  ["estatisticas", "Estatísticas", "chart", false, ["*"]],
  ["prefichas", "Pré-fichas", "inbox", false, ["prefichas.ver", "prefichas.nucleo"]],
  ["nucleos", "Núcleos", "pin", false, ["nucleos.editar"]],
  ["edicoes", "Edições", "layers", false, ["prefichas.ver"]],
  ["pessoas", "Pessoas", "user", false, QUADRANTE],
  ["relatorios", "Relatórios", "chart", false, QUADRANTE],
  ["usuarios", "Usuários", "shield", false, ["usuarios.gerenciar"]],
  ["auditoria", "Auditoria", "shield", false, ["*"]],
  ["configuracoes", "Configurações", "settings", false, ["configuracao.gerenciar"]],
];

export type Camp = { nome: string; usuario: string; permissoes: string[]; edicoes: { id: string; nome: string }[]; escolhida: string | null; novidades: number };

export function Moldura({ slug, camp, logo, sairAction, children }: { slug: string; camp: Camp | null; logo: string | null; sairAction: () => Promise<void>; children: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [, , trechoBruto = "", id = ""] = usePathname().split("/");
  const router = useRouter();
  const [selecao, setSelecao] = useState<string | null>(null);
  if (PUBLICAS.includes(trechoBruto)) return <div className="publica"><Faixa /><main>{logo && <img src={logo} alt="" className="mx-auto mb-3 h-20 w-auto" />}{children}</main></div>;
  if (!camp) return <main>{children}</main>;

  const atual = DENTRO[trechoBruto] ?? trechoBruto;
  const missao = camp.edicoes.find((e) => e.id === id) ?? camp.edicoes.find((e) => e.id === camp.escolhida) ?? camp.edicoes[0];
  const trocar = () => {
    const nova = selecao ?? missao.id;
    document.cookie = `edicao=${nova}; path=/; max-age=31536000; samesite=lax`;
    setSelecao(null);
    setAberto(false);
    if (NAV.find((n) => n[0] === trechoBruto)?.[3]) router.push(`/${slug}/${trechoBruto}/${nova}`);
    else router.refresh();
  };
  const itens = NAV.filter((n) => (!n[4].length || n[4].some((p) => pode(camp.permissoes, p))) && (!n[3] || missao));

  const lateral = (
    <>
      <Faixa />
      <div className="px-5 pb-4 pt-5">
        {logo && <img src={logo} alt="" className="mb-3 h-14 w-auto rounded-md bg-white p-1" />}
        <div className="leading-tight">
          <p className="font-display text-lg font-semibold tracking-wide">{camp.nome}</p>
          <p className="text-[0.6rem] uppercase tracking-[0.2em] text-brass-bright">Movimento Campista</p>
        </div>
        {missao && (
          <div className="mt-5">
            <select aria-label="Missão" key={missao.id} defaultValue={missao.id} onChange={(e) => setSelecao(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-white/10 px-2.5 py-2 text-xs text-paper transition-colors hover:bg-white/15">
              {camp.edicoes.map((m) => <option key={m.id} value={m.id} className="text-ink-soft">{m.nome}</option>)}
            </select>
            <button type="button" onClick={trocar} className="mt-2 w-full rounded-lg bg-brass py-2 text-xs font-semibold uppercase tracking-wide text-ink transition-colors hover:bg-brass-bright">
              Trocar missão
            </button>
          </div>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {itens.map(([rota, rotulo, icone, porEdicao]) => {
          const on = atual === rota;
          return (
            <Link key={rota} href={`/${slug}${rota && "/" + rota}${porEdicao ? "/" + missao.id : ""}`} onClick={() => setAberto(false)} aria-current={on ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-[0.8125rem] transition-all duration-150 ${
                on ? "bg-white/12 font-medium text-white shadow-[inset_3px_0_0_var(--brass-bright)]" : "text-paper/75 hover:bg-white/8 hover:text-white"}`}>
              <Icon name={icone} className={`h-[17px] w-[17px] shrink-0 transition-colors ${on ? "text-brass-bright" : "text-paper/55 group-hover:text-brass-bright"}`} />
              <span className="truncate">{rotulo}</span>
              {rota === "configuracoes" && camp.novidades > 0 && <span title="Há versão nova" className="ml-auto rounded-full bg-brass px-1.5 text-[0.65rem] font-semibold text-ink">{camp.novidades}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-3 border-t border-white/10 px-4 py-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold">{camp.usuario.charAt(0).toUpperCase()}</span>
        <Link href="/" title="Trocar de acampamento" className="min-w-0 flex-1 truncate text-xs text-paper/80 hover:text-white">{camp.usuario}</Link>
        <form action={sairAction}>
          <button aria-label="Sair" title="Sair" className="rounded-md p-1.5 text-paper/60 transition-colors hover:bg-white/10 hover:text-brass-bright">
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <div data-tela className="barra md:hidden flex items-center justify-between bg-ink text-paper px-4 py-3 sticky top-0 z-30">
        <div>
          <p className="font-display text-lg tracking-wide leading-none">{camp.nome}</p>
          {missao && <p className="text-[0.65rem] text-paper/60 mt-0.5">{missao.nome}</p>}
        </div>
        <button type="button" onClick={() => setAberto(true)} aria-label="Abrir menu" className="p-2 -mr-2 text-paper"><Icon name="menu" className="h-6 w-6" /></button>
      </div>
      <aside data-tela className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink text-paper md:flex">{lateral}</aside>
      {aberto && (
        <div data-tela className="md:hidden fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-ink text-paper shadow-2xl">
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar menu" className="absolute top-4 right-4 p-1 text-paper/70"><Icon name="close" className="h-5 w-5" /></button>
            {lateral}
          </aside>
        </div>
      )}
      <main className="min-w-0 flex-1 p-3 sm:p-4 md:p-6">{children}</main>
    </div>
  );
}
