"use client";
import { useEffect, useState, useTransition } from "react";
import type { Resposta } from "@/lib/piozinho.mjs";
import { perguntar } from "./acao";

type Fala = { pergunta: string; resposta?: Resposta };

const ESCONDIDO = "mascote-escondido";

/** O canto da tela: o mascote São Piozinho. Quem tem permissão conversa com ele; os demais recebem uma saudação. */
export function Canto({ slug, assistente }: { slug: string; assistente: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [balao, setBalao] = useState(false);
  const [escondido, setEscondido] = useState(false);
  useEffect(() => { try { setEscondido(localStorage.getItem(ESCONDIDO) === "1"); } catch {} }, []);
  function esconder(sim: boolean) {
    setEscondido(sim);
    setBalao(false);
    try { localStorage.setItem(ESCONDIDO, sim ? "1" : "0"); } catch {}
  }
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
      {balao && !aberto && (
        <div className="card w-64 p-3 text-sm shadow-xl">
          <p className="font-semibold text-[var(--ink)]">Paz e bem! Eu sou o São Piozinho.</p>
          <p className="mt-1">Reze, tenha esperança e não se preocupe.</p>
          <button onClick={() => esconder(true)} className="btn-link mt-2 text-xs">Esconder o mascote</button>
        </div>
      )}
      {aberto && (
        <section aria-label="São Piozinho" className="card flex w-[min(92vw,24rem)] max-h-[70vh] flex-col p-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[var(--ink)]">São Piozinho</h2>
            <span className="flex gap-3">
              {!escondido && <button onClick={() => { esconder(true); setAberto(false); }} className="btn-link text-xs">Esconder o mascote</button>}
              <button onClick={() => setAberto(false)} className="btn-link text-xs">Fechar</button>
            </span>
          </div>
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
      {escondido ? (
        <div className="flex gap-2">
          <button onClick={() => esconder(false)} className="btn-link text-xs">Mostrar mascote</button>
          {assistente && !aberto && <button onClick={() => setAberto(true)} className="btn-primary rounded-full px-4 py-3 text-sm shadow-lg">São Piozinho</button>}
        </div>
      ) : (
        <button onClick={() => { if (assistente) setAberto(!aberto); else setBalao(!balao); }} aria-expanded={balao || aberto} aria-label="São Piozinho"
          className="w-14 md:w-20 cursor-pointer transition-transform motion-safe:hover:-rotate-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sao-piozinho.svg" alt="" width={200} height={240} className="h-auto w-full" />
        </button>
      )}
    </div>
  );
}
