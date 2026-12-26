"use client";
import { useState, useTransition } from "react";
import type { Resposta } from "@/lib/piozinho.mjs";
import { perguntar } from "./acao";

type Fala = { pergunta: string; resposta?: Resposta };

export function Piozinho({ slug }: { slug: string }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [falas, setFalas] = useState<Fala[]>([]);
  const [esperando, iniciar] = useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const pergunta = texto.trim();
    if (!pergunta || esperando) return;
    setTexto("");
    setFalas((f) => [...f, { pergunta }]);
    iniciar(async () => {
      const resposta = await perguntar(slug, pergunta).catch(() => ({ titulo: "São Piozinho", linhas: ["Não consegui responder agora."] }));
      setFalas((f) => f.map((x, i) => (i === f.length - 1 ? { ...x, resposta } : x)));
    });
  }

  return (
    <div data-tela className="naoimprime fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      {aberto && (
        <section aria-label="São Piozinho" className="card flex w-[min(92vw,24rem)] max-h-[70vh] flex-col p-3 shadow-xl">
          <h2 className="font-semibold text-[var(--ink)]">São Piozinho</h2>
          <div className="my-2 flex-1 space-y-3 overflow-y-auto text-sm" aria-live="polite">
            {!falas.length && <p className="text-[var(--ink-soft)]/70">Pergunte, por exemplo: “quantos estão na fila do Sênior?”</p>}
            {falas.map((f, i) => (
              <div key={i} className="space-y-1">
                <p className="ml-8 rounded-lg bg-[var(--ink)] px-3 py-2 text-white">{f.pergunta}</p>
                {f.resposta ? (
                  <div className="mr-4 rounded-lg border border-[var(--line)] px-3 py-2">
                    <p className="font-medium">{f.resposta.titulo}</p>
                    {f.resposta.linhas.map((l, j) => <p key={j} className="break-words">{l}</p>)}
                  </div>
                ) : <p className="text-[var(--ink-soft)]/70">Procurando…</p>}
              </div>
            ))}
          </div>
          <form onSubmit={enviar} className="flex gap-2">
            <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} aria-label="Sua pergunta" placeholder="Sua pergunta" className="input min-w-0 flex-1" />
            <button disabled={esperando} className="btn-primary px-3 py-2 text-sm">Perguntar</button>
          </form>
        </section>
      )}
      <button onClick={() => setAberto(!aberto)} aria-expanded={aberto} className="btn-primary rounded-full px-4 py-3 text-sm shadow-lg">
        {aberto ? "Fechar" : "São Piozinho"}
      </button>
    </div>
  );
}
