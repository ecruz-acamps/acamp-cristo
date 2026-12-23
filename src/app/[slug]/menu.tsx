"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Faixa } from "../faixa";
import { Icon } from "../icones";

const PUBLICAS = ["inscricao", "cerco", "ficha", "servir"];
const ICONES: Record<string, string> = { "": "home", prefichas: "inbox", edicoes: "flag", "fichas-online": "clipboard", nucleos: "pin", servos: "users", pessoas: "user", relatorios: "chart", configuracoes: "settings", usuarios: "key" };
// telas internas de um módulo marcam o item do módulo
const DENTRO: Record<string, string> = { tribos: "edicoes", formacao: "servos", escala: "servos", inscricoes: "servos", evangelizacao: "servos", fichas: "prefichas", acompanhar: "prefichas" };

export function Moldura({ slug, camp, children }: { slug: string; camp: { nome: string; itens: [string, string][] } | null; children: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const trecho = usePathname().split("/")[2] ?? "";
  if (PUBLICAS.includes(trecho)) return (
    <div className="publica"><header className="cabeca"><Faixa /><img src="/logo.png" alt="" /></header><main>{children}</main></div>);
  if (!camp) return <main>{children}</main>;
  const atual = DENTRO[trecho] ?? trecho;
  return (
    <div className="app">
      <header className="barra">
        <div><img src="/logo.png" alt="" /> {camp.nome}</div>
        <button type="button" aria-label="Abrir menu" aria-expanded={aberto} onClick={() => setAberto(true)}><Icon name="menu" /></button>
      </header>
      <aside className={aberto ? "lado aberto" : "lado"} onClick={(e) => { if ((e.target as HTMLElement).closest("a, button")) setAberto(false); }}>
        <Faixa />
        <div className="marca"><img src="/logo.png" alt="" /><div><strong>{camp.nome}</strong><span>Movimento Campista</span></div></div>
        <nav>
          {[["", "Início"], ...camp.itens].map(([rota, texto]) => (
            <Link key={rota} href={`/${slug}${rota && "/" + rota}`} aria-current={atual === rota ? "page" : undefined}><Icon name={ICONES[rota]} />{texto}</Link>))}
        </nav>
        <div className="rodape"><Link href="/"><Icon name="logout" />Trocar acampamento ou sair</Link></div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
