import { Faixa } from "./faixa";

/** Cartão das telas de acesso (esqueci e redefinir a senha). */
export function Cartao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <main data-tela className="min-h-screen flex items-center justify-center p-4 bg-ink">
      <div className="relative bg-card rounded-lg shadow-2xl p-8 pt-9 w-full max-w-sm space-y-4 border border-line overflow-hidden">
        <Faixa className="absolute inset-x-0 top-0 !h-1.5" />
        <h1 className="font-display text-2xl text-ink text-center">{titulo}</h1>
        {children}
      </div>
    </main>
  );
}
