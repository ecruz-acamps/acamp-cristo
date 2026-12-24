"use client";
import { useEffect, useState } from "react";
import type { SituacaoHa } from "@/lib/alta-disponibilidade";
import { solicitarHa } from "./ha/acoes";

export function AltaDisponibilidade({ slug, inicial }: { slug: string; inicial: SituacaoHa }) {
  const [s, setS] = useState(inicial);
  const [erro, setErro] = useState("");
  const [fora, setFora] = useState(false);
  const e = s.estado;

  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/${slug}/configuracoes/ha`, { cache: "no-store" });
        if (!r.ok) throw new Error();
        setS(await r.json());
        setFora(false);
      } catch {
        setFora(true); // durante uma troca o sistema fica fora do ar por cerca de um minuto
      }
    }, s.pedido ? 3000 : 15000);
    return () => clearInterval(t);
  }, [slug, s.pedido]);

  async function enviar(acao: string, campos?: Record<string, string>, pergunta?: string) {
    if (pergunta && !window.confirm(pergunta)) return;
    setErro("");
    const r = await solicitarHa(slug, acao, campos).catch(() => ({ erro: "Não foi possível enviar o pedido." }));
    if (r.erro) return setErro(r.erro);
    setS((a) => ({ ...a, pedido: true, resultado: null }));
  }

  if (!e) return <div className="card p-4 text-sm">A alta disponibilidade ainda não está instalada neste servidor. Rode uma vez no servidor: <code>git pull && ./instalar.sh</code></div>;
  const rotulo = "block text-sm font-medium";
  const linha = (nome: string, valor: React.ReactNode) => <p className="text-sm">{nome}: <strong>{valor}</strong></p>;

  return (
    <div className="space-y-4 max-w-xl">
      <div className="card p-4 space-y-2">
        <h2 className="font-medium text-[var(--ink)]">Chave deste servidor</h2>
        <p className="text-sm text-[var(--ink-soft)]/80">Informe esta linha no outro servidor.</p>
        <pre className="whitespace-pre-wrap break-all rounded bg-[var(--paper)] p-3 text-xs">{e.chavePublica}</pre>
        <button type="button" className="qd-btn qd-btn-ghost text-sm" onClick={() => navigator.clipboard?.writeText(e.chavePublica ?? "")}>Copiar</button>
      </div>

      {(s.pedido || fora) && <p role="status" className="card p-3 text-sm">{fora ? "O sistema está reiniciando…" : "Aguardando o servidor…"}</p>}
      {s.semResposta && <p role="alert" className="text-sm text-[var(--signal)]">O servidor não respondeu. Confira: <code>systemctl status acamp-ha-pedido.path</code></p>}
      {s.resultado && !s.pedido && <p role="status" className={`card p-3 text-sm ${s.resultado.ok ? "" : "text-[var(--signal)]"}`}>{s.resultado.ok ? "Pedido atendido. " : "O pedido falhou. "}{s.resultado.mensagem}</p>}
      {erro && <p role="alert" className="text-sm text-[var(--signal)]">{erro}</p>}

      {e.papel ? (
        <div className="card p-4 space-y-2">
          <h2 className="font-medium text-[var(--ink)]">Situação</h2>
          {linha(e.esteNome ?? "Este servidor", e.papel)}
          {linha(e.outroNome ?? "Outro servidor", e.papelOutro || "não alcançado")}
          {linha("Réplica do banco", e.replicaOk ? "em dia" : "parada")}
          {linha("Troca automática", e.testemunha?.armada ? `ligada (${e.testemunha.votosNoAr} de ${e.testemunha.votosTotal} votos no ar)` : "desligada: falta a testemunha")}
          {e.versaoOutro && e.versaoOutro !== e.versao && <p className="text-sm">O outro servidor ainda está atualizando.</p>}
          {s.parado && <p role="alert" className="text-sm text-[var(--signal)]">A situação não é atualizada há mais de 3 minutos. Confira no servidor: <code>sudo acamp-ha estado</code></p>}
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" className="btn-primary px-4 py-2 text-sm" disabled={s.pedido || !e.replicaOk || e.papelOutro !== "reserva"}
              onClick={() => enviar("alternar", undefined, `Passar o sistema para ${e.outroNome}?\n\nEle fica fora do ar por cerca de 1 minuto.`)}>Alternar para {e.outroNome}</button>
            <button type="button" className="text-sm text-[var(--signal)] px-2" disabled={s.pedido}
              onClick={() => enviar("desativar", undefined, "Desativar a alta disponibilidade?\n\nEste volta a ser um servidor único.")}>Desativar</button>
          </div>
        </div>
      ) : (
        <form className="card p-4 grid gap-3" action={(f) => enviar("configurar", Object.fromEntries(f) as Record<string, string>,
          "Ligar a alta disponibilidade com ESTE servidor como ativo?\n\nO banco reinicia e o sistema fica fora do ar por alguns instantes.")}>
          <h2 className="font-medium text-[var(--ink)]">Ligar (este servidor é o ativo)</h2>
          <p className="text-sm text-[var(--ink-soft)]/80">Antes, prepare o segundo servidor com <code>./instalar.sh --reserva</code>: ele mostra a chave dele.</p>
          <label className={rotulo}>Nome deste servidor<input className="input mt-1" name="este_nome" required maxLength={40} defaultValue="Servidor 1" /></label>
          <label className={rotulo}>Nome do outro<input className="input mt-1" name="outro_nome" required maxLength={40} defaultValue="Servidor 2" /></label>
          <label className={rotulo}>IP do outro na VPN<input className="input mt-1" name="outro_ip" required maxLength={15} placeholder="10.0.0.2" /></label>
          <label className={rotulo}>Chave do outro servidor<textarea className="input mt-1" name="chave_outro" required rows={3} placeholder="ssh-ed25519 …" /></label>
          <button className="btn-primary px-4 py-2 text-sm justify-self-start" disabled={s.pedido}>Ligar alta disponibilidade</button>
        </form>
      )}
    </div>
  );
}
