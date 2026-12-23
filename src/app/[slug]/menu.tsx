"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PUBLICAS = ["inscricao", "cerco", "ficha", "servir"];

export function Menu({ slug, nome, itens }: { slug: string; nome: string; itens: [string, string][] }) {
  const trecho = usePathname().split("/")[2] ?? "";
  if (PUBLICAS.includes(trecho)) return null;
  // telas internas de um módulo marcam o item do módulo
  const atual = ({ tribos: "edicoes", formacao: "servos", escala: "servos", inscricoes: "servos", evangelizacao: "servos", fichas: "prefichas", acompanhar: "prefichas" } as Record<string, string>)[trecho] ?? trecho;
  return (
    <header className="topo"><div>
      <div className="marca"><Link href={`/${slug}`}><strong>{nome}</strong></Link><Link href="/">Trocar acampamento ou sair</Link></div>
      <nav>
        {[["", "Início"], ...itens].map(([rota, texto]) => (
          <Link key={rota} href={`/${slug}${rota && "/" + rota}`} aria-current={atual === rota ? "page" : undefined}>{texto}</Link>))}
      </nav>
    </div></header>
  );
}
