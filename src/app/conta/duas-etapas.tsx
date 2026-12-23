"use client";
import { useActionState } from "react";
import { acaoDuasEtapas } from "./acoes";

export function DuasEtapas({ ativo, reservas, qr, segredo }: { ativo: boolean; reservas: number; qr: string | null; segredo: string | null }) {
  const [r, acao, enviando] = useActionState(acaoDuasEtapas, {});
  const senha = <label>Sua senha<input name="senha" type="password" autoComplete="current-password" required /></label>;
  const digito = (rotulo: string) => <label>{rotulo}<input name="codigo" autoComplete="one-time-code" maxLength={20} required /></label>;
  return (<>
    <h2>Login em duas etapas</h2>
    {r.erro && <p className="erro">{r.erro}</p>}
    {r.reservas && (<>
      <p><strong>Ligado. Guarde estes códigos de reserva agora: eles não aparecem de novo.</strong> Cada um entra uma vez, se você ficar sem o celular.</p>
      <pre>{r.reservas.join("\n")}</pre>
    </>)}
    {ativo ? (
      <form className="col" action={acao}>
        <p>Ligado. Códigos de reserva restantes: {reservas}.</p>
        <input type="hidden" name="passo" value="desativar" />
        {senha}{digito("Código do aplicativo ou de reserva")}
        <button disabled={enviando}>Desligar</button>
      </form>
    ) : qr ? (<>
      <form className="col" action={acao}>
        <p>1. No aplicativo autenticador (Google Authenticator, Microsoft Authenticator…), leia o QR code.</p>
        <img src={qr} alt="QR code para o aplicativo autenticador" width={200} height={200} />
        <p>Ou digite a chave: <code style={{ overflowWrap: "anywhere" }}>{segredo}</code></p>
        <p>2. Digite o código que o aplicativo mostrar.</p>
        <input type="hidden" name="passo" value="ativar" />
        {digito("Código de 6 dígitos")}
        <button disabled={enviando}>Confirmar e ligar</button>
      </form>
    </>) : (
      <form className="col" action={acao}>
        <p>Além da senha, pede um código do seu celular a cada entrada.</p>
        <input type="hidden" name="passo" value="preparar" />
        {senha}
        <button disabled={enviando}>Começar</button>
      </form>
    )}
  </>);
}
