"use client";
import { useEffect, useRef, useState } from "react";
import type { Situacao } from "@/lib/atualizacao";
import { solicitar } from "./atualizacao/acoes";

const ROTULO = { parado: "nenhuma atualização em andamento", rodando: "preparando a versão nova…", concluido: "concluída", falhou: "falhou (veja o registro abaixo)" };

export function Atualizar({ slug, inicial }: { slug: string; inicial: Situacao }) {
  const [s, setS] = useState(inicial);
  const [erro, setErro] = useState("");
  const [fora, setFora] = useState(false);
  const versao = useRef(inicial.versao);
  const log = useRef<HTMLPreElement>(null);
  const andando = s.pedido || s.estado === "rodando";

  async function consultar() {
    try {
      const r = await fetch(`/${slug}/configuracoes/atualizacao`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const novo: Situacao = await r.json();
      // a tela também mudou de versão: recarrega
      if (novo.versao && novo.versao !== versao.current) return window.location.reload();
      setS(novo);
      setFora(false);
    } catch {
      setFora(true);
    }
  }
  useEffect(() => {
    if (!andando) return;
    const t = setInterval(consultar, 3000);
    return () => clearInterval(t);
  }, [andando]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [s.log]);

  async function enviar(o: "atualizar" | "verificar") {
    if (o === "atualizar" && !window.confirm("Atualizar o sistema agora?\n\nEle vale para todos os acampamentos. No fim reinicia sozinho e fica fora do ar por alguns instantes.")) return;
    setErro("");
    const r = await solicitar(slug, o).catch(() => ({ erro: "Não foi possível enviar o pedido." }));
    if (r.erro) return setErro(r.erro);
    await consultar();
    if (o === "verificar") setTimeout(consultar, 5000);
  }

  if (!s.instalado) return <div className="card p-4 text-sm">A atualização pela tela ainda não está ligada neste servidor. Rode uma vez no servidor: <code>git pull && ./instalar.sh</code></div>;
  return (
    <div className="card space-y-3 p-4">
      {s.novidades.length > 0 && !andando && (
        <div className="rounded-lg border border-[var(--sky)]/50 bg-[var(--sky)]/10 p-3">
          <p className="text-sm font-medium text-[var(--ink)]">Nova versão disponível</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">{s.novidades.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
      )}
      <p className="text-sm">Versão no ar: <strong>{s.versao}</strong> · Situação: <strong>{fora ? "reiniciando…" : s.pedido ? "aguardando o servidor…" : ROTULO[s.estado]}</strong></p>
      <p className="text-xs text-[var(--ink-soft)]/70">
        {s.verificado ? `Verificado em ${new Date(s.verificado).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. ` : ""}
        {s.novidades.length === 0 && s.verificado ? "O sistema está na versão mais recente. " : ""}{s.erro} O servidor confere sozinho a cada 30 minutos.
      </p>
      {s.semResposta && s.estado !== "rodando" && <p role="alert" className="text-sm text-[var(--signal)]">O servidor não respondeu. Confira: <code>systemctl status acamp-atualizar.path</code></p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => enviar("atualizar")} disabled={andando} className="btn-primary px-4 py-2">{andando ? "Atualizando…" : "Atualizar o sistema"}</button>
        <button type="button" onClick={() => enviar("verificar")} disabled={andando} className="qd-btn qd-btn-ghost text-sm">Verificar agora</button>
      </div>
      {erro && <p role="alert" className="text-sm text-[var(--signal)]">{erro}</p>}
      {s.log && <pre ref={log} className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-[var(--paper)] p-3 text-xs">{s.log}</pre>}
    </div>
  );
}
