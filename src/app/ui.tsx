// Peças de tela no formato do sistema antigo.
import Link from "next/link";

export const TH = "text-left px-4 py-2";
export const TD = "px-4 py-2";

export function Titulo({ texto, sub, children }: { texto: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{texto}</h1>
        {children && <span className="naoimprime flex flex-wrap gap-2">{children}</span>}
      </div>
      {sub && <p className="mt-1 text-sm text-[var(--ink-soft)]/70">{sub}</p>}
    </div>
  );
}

export function Aviso({ erro, children }: { erro?: boolean; children: React.ReactNode }) {
  if (!children) return null;
  return erro
    ? <p role="alert" className="card p-3 mb-4 text-sm font-medium text-[var(--signal)]">{children}</p>
    : <p role="status" className="mb-4 rounded-lg border border-green-600/40 bg-green-600/10 px-4 py-2 text-sm text-green-800">{children}</p>;
}

export function Abas({ itens, atual }: { itens: [chave: string, rotulo: React.ReactNode, href: string][]; atual: string }) {
  return (
    <nav className="flex flex-wrap gap-x-5 gap-y-1 mb-4 text-sm border-b border-[var(--line)]">
      {itens.map(([chave, rotulo, href]) => (
        <Link key={chave} href={href} aria-current={chave === atual ? "page" : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 px-1 pb-2 ${chave === atual ? "border-[var(--sky)] font-medium text-[var(--ink)]" : "border-transparent text-[var(--ink-soft)]/70"}`}>
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}

export function Tabela({ colunas, children, titulo }: { colunas?: string[]; titulo?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card overflow-hidden mb-6">
      {titulo && <div className="qd-card-head">{titulo}</div>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          {colunas && <thead className="qd-thead"><tr>{colunas.map((c, i) => <th key={i} className={TH}>{c}</th>)}</tr></thead>}
          <tbody className="divide-y divide-[var(--line)]">{children}</tbody>
        </table>
      </div>
    </div>
  );
}
