import type { TransactionSql } from "postgres";
import { chaveLegivel, favorecidoLegivel, lerPix } from "@/lib/pix.mjs";
import { urlPublica } from "@/lib/email.mjs";
import { MENSAGENS, modeloDe, type TipoMensagem } from "@/lib/whatsapp-regras.mjs";
import type { Integracao } from "@/lib/whatsapp";
import { acaoPix } from "./pix-acoes";

export const carregarPix = async (tx: TransactionSql) => ((await tx`select * from app.integracao`)[0] ?? null) as Integracao | null;

export function PixWhatsapp({ slug, c, aviso, falha }: { slug: string; c: Integracao | null; aviso?: string; falha?: string }) {
  const acao = acaoPix.bind(null, slug);
  const tipo = (v: string) => <input type="hidden" name="acao" value={v} />;
  const pix = c?.pix ? lerPix(c.pix) : null;
  const titulo = "font-medium text-[var(--ink)]", nota = "text-sm text-[var(--ink-soft)]/80", rotulo = "block text-sm font-medium";
  const salvar = "btn-primary px-4 py-2 text-sm justify-self-start";
  return (
    <div className="space-y-4">
      {aviso && <p role="status" className="rounded-lg border border-green-600/40 bg-green-600/10 px-4 py-2 text-sm text-green-800">{aviso}</p>}
      {falha && <p role="alert" className="card p-3 text-sm text-[var(--signal)]">{falha}</p>}
      <form action={acao} className="card p-4 grid gap-3">{tipo("pix")}
        <h2 className={titulo}>Pix da inscrição</h2>
        <p className={nota}>Aparece na ficha online depois do envio, com QR Code. Cole o Pix copia e cola gerado no banco, de preferência sem valor fixo. Em branco não mostra.</p>
        <textarea name="pix" rows={3} aria-label="Pix copia e cola" className="input font-mono text-xs" defaultValue={c?.pix ?? ""} />
        {pix?.ok && <p className={nota}>Favorecido: {favorecidoLegivel(pix.pix.favorecido)} · chave {chaveLegivel(pix.pix.chave)}</p>}
        <button className={salvar}>Salvar Pix</button>
      </form>
      <form action={acao} className="card p-4 grid gap-3">{tipo("whatsapp")}
        <h2 className={titulo}>WhatsApp (Orkesio)</h2>
        <p className={nota}>Avisa a pessoa quando a ficha é aprovada ou devolvida, e o núcleo quando ela é preenchida. Use a conta da Orkesio deste acampamento.</p>
        <label className={rotulo}>Endereço da conta<input name="url" className="input mt-1" placeholder="equipe.orkesio.dev" defaultValue={c?.wa_url?.replace("https://", "") ?? ""} /></label>
        <label className={rotulo}>Token<input name="token" type="password" autoComplete="off" className="input mt-1" placeholder={c?.wa_token ? `guardado (termina em ${c.wa_token.slice(-4)}); em branco mantém` : ""} /></label>
        <label className={rotulo}>ID da inbox<input name="inbox" className="input mt-1" defaultValue={c?.wa_inbox ?? ""} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="ativo" defaultChecked={c?.wa_ativo} /> Enviar os avisos automáticos</label>
        <button className={salvar}>Salvar WhatsApp</button>
      </form>
      <div className="card p-4 space-y-3">
        <h2 className={titulo}>Conexão e comprovantes</h2>
        <p className={nota}>Ligado, a pessoa manda a foto ou o PDF do comprovante para o WhatsApp do acampamento e ele entra na ficha. Precisa de endereço público com HTTPS{urlPublica() ? "" : " (o endereço ainda não foi informado no painel da plataforma)"}.</p>
        <p className="text-sm">Comprovantes: <strong>{c?.wa_segredo ? `ligados, pelo número ${c.wa_numero}` : "desligados"}</strong></p>
        <div className="flex flex-wrap gap-3">
          <form action={acao}>{tipo("testar")}<button className="qd-btn qd-btn-ghost text-sm">Testar conexão</button></form>
          <form action={acao}>{tipo(c?.wa_segredo ? "desligar_comprovantes" : "ligar_comprovantes")}<button className="qd-btn qd-btn-ghost text-sm">{c?.wa_segredo ? "Desligar comprovantes" : "Ligar comprovantes"}</button></form>
        </div>
      </div>
      <form action={acao} className="card p-4 grid gap-3">{tipo("modelos")}
        <h2 className={titulo}>Mensagens</h2>
        {(Object.keys(MENSAGENS) as TipoMensagem[]).map((k) => (
          <label key={k} className={rotulo}>{MENSAGENS[k].titulo}
            <textarea name={k} rows={6} maxLength={3000} className="input mt-1" defaultValue={modeloDe(c?.modelos, k)} />
            <span className={`${nota} font-normal`}>Campos: {MENSAGENS[k].campos.map((x) => `{${x}}`).join(" ")}. Em branco volta ao texto padrão.</span>
          </label>))}
        <button className={salvar}>Salvar mensagens</button>
      </form>
    </div>
  );
}
