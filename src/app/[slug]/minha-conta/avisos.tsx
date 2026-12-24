"use client";
import { useEffect, useState } from "react";

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
type Sub = { endpoint: string; keys?: Record<string, string> };

export function Avisos({ chave, ligar, desligar }: { chave: string; ligar: (s: Sub) => Promise<boolean>; desligar: (endpoint: string) => Promise<void> }) {
  const [estado, setEstado] = useState<"vendo" | "sem" | "desligado" | "ligado" | "negado" | "erro">("vendo");
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setEstado("sem");
    navigator.serviceWorker.register("/sw.js").then((r) => r.pushManager.getSubscription()).then((s) => setEstado(s ? "ligado" : "desligado")).catch(() => setEstado("sem"));
  }, []);
  async function ativar() {
    try {
      if ((await Notification.requestPermission()) !== "granted") return setEstado("negado");
      const r = await navigator.serviceWorker.ready;
      const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) });
      setEstado((await ligar(s.toJSON() as Sub)) ? "ligado" : "erro");
    } catch { setEstado("erro"); }
  }
  async function parar() {
    const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (s) { await desligar(s.endpoint); await s.unsubscribe(); }
    setEstado("desligado");
  }
  if (estado === "vendo") return null;
  return (<>
    <h2>Avisos no celular</h2>
    {estado === "sem" ? <p>Este navegador não recebe avisos. No iPhone, adicione esta página à Tela de Início e abra por lá.</p>
      : estado === "negado" ? <p>Os avisos estão bloqueados nas configurações do navegador.</p>
      : <div className="col"><p>{estado === "ligado" ? "Avisos ativados neste aparelho." : "Receba um aviso quando a situação da sua pré-ficha mudar."}</p>
        {estado === "erro" && <p className="erro">Não consegui ativar os avisos.</p>}
        <button type="button" onClick={estado === "ligado" ? parar : ativar}>{estado === "ligado" ? "Desativar avisos" : "Ativar avisos"}</button></div>}
  </>);
}
