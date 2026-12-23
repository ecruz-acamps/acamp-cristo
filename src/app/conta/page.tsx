import Link from "next/link";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { contaDaSessao, estadoDuasEtapas, trocarSenha } from "@/lib/auth";
import { endereco } from "@/lib/totp.mjs";
import { DuasEtapas } from "./duas-etapas";

const ERROS: Record<string, string> = {
  atual: "Senha atual incorreta (após 5 erros, aguarde 15 minutos).", curta: "A nova senha precisa ter de 10 a 200 caracteres.",
  igual: "A nova senha precisa ser diferente da atual.", repetida: "As duas senhas novas não conferem.",
};

async function acao(dados: FormData) {
  "use server";
  const t = (k: string) => String(dados.get(k) ?? "");
  const r = t("nova") !== t("repetida") ? "repetida" : await trocarSenha(t("atual"), t("nova"));
  redirect(`/conta?r=${r}`);
}

export default async function Conta({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const { email, trocar } = await contaDaSessao();
  const e = trocar ? null : await estadoDuasEtapas();
  const qr = e && !e.ativo && e.pendente
    ? `data:image/svg+xml;base64,${Buffer.from(await QRCode.toString(endereco(e.email, e.pendente), { type: "svg", margin: 1 })).toString("base64")}` : null;
  return (<main className="inicio">
    {!trocar && <p><Link href="/">← Acampamentos</Link></p>}
    <h1>Minha senha</h1>
    <p>{email}</p>
    {trocar && <p><strong>Sua senha é provisória. Crie uma senha sua para continuar.</strong></p>}
    {r === "ok" && <p><strong>Senha trocada.</strong> <Link href="/">Continuar</Link></p>}
    {r && ERROS[r] && <p className="erro">{ERROS[r]}</p>}
    <form className="col" action={acao}>
      <label>Senha atual<input name="atual" type="password" autoComplete="current-password" required /></label>
      <label>Nova senha<input name="nova" type="password" autoComplete="new-password" minLength={10} required /></label>
      <label>Repita a nova senha<input name="repetida" type="password" autoComplete="new-password" minLength={10} required /></label>
      <button>Trocar senha</button>
    </form>
    {e && <DuasEtapas ativo={e.ativo} reservas={e.reservas} qr={qr} segredo={e.ativo ? null : e.pendente} />}
  </main>);
}
