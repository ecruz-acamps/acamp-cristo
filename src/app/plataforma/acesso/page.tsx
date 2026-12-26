import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { confirmarIdentidade, exigirConta, souPlataforma } from "@/lib/auth";
import { db, noContexto } from "@/lib/db";
import { CHAVES, SEGREDOS, carregarConfig, cifrar, doEnv } from "@/lib/config.mjs";
import { enderecoRetorno, provedores } from "@/lib/sso.mjs";
import { MODELO_PADRAO } from "@/lib/piozinho.mjs";
import { Aviso, Titulo } from "../../ui";

export const dynamic = "force-dynamic";

const ERROS: Record<string, string> = {
  senha: "Senha ou código não conferem (ou houve muitas tentativas: aguarde 15 minutos). Se a sua conta só entra pelo Google ou Microsoft, crie uma senha em “Esqueci minha senha”.",
  endereco: "O endereço do sistema precisa ser como https://acamp.suaentidade.org (sem caminho no fim).",
  locatario: "O ID do diretório (Entra) é um código no formato 00000000-0000-0000-0000-000000000000.",
  dominio: "O domínio do Google é só o domínio, como suaentidade.org.",
  modelo: "O nome do modelo tem só letras minúsculas, números, ponto e hífen.",
  porta: "A porta de e-mail é um número, normalmente 587 ou 465.",
  emergencia: "A conta de emergência precisa ser o e-mail de um administrador já cadastrado.",
  provedor: "Para obrigar os administradores, configure o Google ou a Microsoft e um endereço https.",
  vinculo: "Antes de obrigar, salve sem essa opção, saia e entre uma vez pelo botão do Google ou da Microsoft.",
};

async function exigirPlataforma() {
  const contaId = await exigirConta();
  if (!(await souPlataforma(contaId))) notFound();
  return contaId;
}

async function salvar(dados: FormData) {
  "use server";
  const contaId = await exigirPlataforma();
  const volta = (erro: string): never => redirect(`/plataforma/acesso?erro=${erro}`);
  if (!(await confirmarIdentidade(String(dados.get("senha") ?? ""), String(dados.get("codigo") ?? "")))) volta("senha");

  await carregarConfig(db());
  const antes = { ...process.env };
  const depois: Record<string, string> = {}, gravar: Record<string, string | null> = {};
  for (const k of CHAVES) {
    let v = String(dados.get(k) ?? "").trim().slice(0, 500);
    if (k === "SSO_OBRIGATORIO_ADMIN") v = dados.get(k) ? "1" : "0";
    if (k === "URL_PUBLICA") v = v.replace(/\/+$/, "");
    if (k === "GOOGLE_DOMINIO" || k === "CONTA_EMERGENCIA" || k === "ENTRA_TENANT_ID") v = v.toLowerCase();
    if (SEGREDOS.includes(k)) {
      // campo vazio mantém o segredo salvo
      if (dados.get(`apagar_${k}`)) { gravar[k] = null; depois[k] = doEnv()[k]; }
      else if (v) { gravar[k] = cifrar(v); depois[k] = v; }
      else depois[k] = antes[k] ?? "";
    } else {
      // igual ao .env (ou vazio): não guarda, e o .env continua valendo
      gravar[k] = v && v !== doEnv()[k] ? v : null;
      depois[k] = gravar[k] ?? doEnv()[k];
    }
  }

  if (depois.URL_PUBLICA && !/^https?:\/\/[^\s/?#]+$/.test(depois.URL_PUBLICA)) volta("endereco");
  if (depois.ENTRA_TENANT_ID && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(depois.ENTRA_TENANT_ID)) volta("locatario");
  if (depois.GOOGLE_DOMINIO && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(depois.GOOGLE_DOMINIO)) volta("dominio");
  if (depois.GEMINI_MODELO && !/^[a-z0-9.-]{1,60}$/.test(depois.GEMINI_MODELO)) volta("modelo");
  if (depois.SMTP_PORT && !(Number(depois.SMTP_PORT) > 0 && Number(depois.SMTP_PORT) < 65536)) volta("porta");
  if (depois.SSO_OBRIGATORIO_ADMIN === "1") {
    const [c] = await db()`select * from app.login_buscar(${depois.CONTA_EMERGENCIA || ""})`;
    const [a] = c.id ? await db()`select app.conta_administra(${c.id}) as sim` : [{ sim: false }];
    if (!a.sim) volta("emergencia");
    if (!provedores(depois).some((p) => enderecoRetorno(p.id, depois))) volta("provedor");
    // ligar agora só depois de alguém ter entrado pelo provedor, para não descobrir um erro já do lado de fora
    if (antes.SSO_OBRIGATORIO_ADMIN !== "1") {
      const [v] = await db()`select app.plataforma_vinculada() as sim`;
      if (!v.sim) volta("vinculo");
    }
  }
  // no Entra o identificador da pessoa muda junto com o aplicativo: os vínculos antigos deixam de valer
  const trocouEntra = !!antes.ENTRA_CLIENT_ID
    && (antes.ENTRA_CLIENT_ID !== depois.ENTRA_CLIENT_ID || antes.ENTRA_TENANT_ID !== depois.ENTRA_TENANT_ID);
  await noContexto(contaId, "", (tx) => tx`select app.config_gravar(${tx.json(gravar)}, ${trocouEntra ? ["microsoft"] : []})`);
  await carregarConfig(db());
  redirect("/plataforma/acesso?ok=1");
}

export default async function Acesso({ searchParams }: { searchParams: Promise<{ erro?: string; ok?: string }> }) {
  await exigirPlataforma();
  const { erro, ok } = await searchParams;
  await carregarConfig(db());
  const v = (k: string) => process.env[k] ?? "";
  const rotulo = "block text-sm font-medium", nota = "text-xs text-[var(--ink-soft)]/70";
  const campo = (k: string, texto: string, mais: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={rotulo}>{texto}<input name={k} defaultValue={v(k)} autoComplete="off" autoCapitalize="none" spellCheck={false} className="input mt-1" {...mais} /></label>
  );
  const segredo = (k: string, texto: string) => (
    <div>
      <label className={rotulo}>{texto}<input name={k} type="password" autoComplete="new-password"
        placeholder={v(k) ? "salvo (deixe vazio para manter)" : ""} className="input mt-1" /></label>
      {v(k) && <label className={`${nota} mt-1 flex items-center gap-2`}><input type="checkbox" name={`apagar_${k}`} /> apagar o que está salvo</label>}
    </div>
  );
  const retorno = (id: string) => enderecoRetorno(id) ?? `https://SEU-ENDERECO/api/sso/${id}/retorno`;
  return (
    <main data-tela className="mx-auto max-w-2xl p-4 md:p-6">
      <p className="mb-3"><Link href="/plataforma" className="btn-link text-sm">Voltar aos acampamentos</Link></p>
      <Titulo texto="Acesso, e-mail e assistente" sub="Vale para todos os acampamentos. Muda na hora, sem reiniciar." />
      {ok && <Aviso>✓ Salvo.</Aviso>}
      {erro && ERROS[erro] && <Aviso erro>{ERROS[erro]}</Aviso>}
      <form action={salvar} className="space-y-4">
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Endereço do sistema</h2>
          {campo("URL_PUBLICA", "Endereço público", { placeholder: "https://acamp.suaentidade.org" })}
          <p className={nota}>Usado nos links de e-mail e WhatsApp. O login Google e Microsoft exige https.</p>
        </section>
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Entrar com Google</h2>
          <p className={`${nota} break-all`}>URI de redirecionamento para cadastrar no Google: <code>{retorno("google")}</code></p>
          {campo("GOOGLE_CLIENT_ID", "ID do cliente")}
          {segredo("GOOGLE_CLIENT_SECRET", "Chave secreta do cliente")}
          {campo("GOOGLE_DOMINIO", "Domínio do Workspace", { placeholder: "suaentidade.org" })}
        </section>
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Entrar com Microsoft (Entra ID)</h2>
          <p className={`${nota} break-all`}>URI de redirecionamento (plataforma Web) para cadastrar no Entra: <code>{retorno("microsoft")}</code></p>
          {campo("ENTRA_TENANT_ID", "ID do diretório (locatário)")}
          {campo("ENTRA_CLIENT_ID", "ID do aplicativo (cliente)")}
          {segredo("ENTRA_CLIENT_SECRET", "Valor do segredo do cliente")}
        </section>
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Administradores</h2>
          {campo("CONTA_EMERGENCIA", "Conta de emergência (continua entrando com senha)", { type: "email" })}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="SSO_OBRIGATORIO_ADMIN" defaultChecked={v("SSO_OBRIGATORIO_ADMIN") === "1"} />
            Os demais administradores só entram pelo Google ou Microsoft</label>
          <p className={nota}>Exija a verificação em duas etapas no próprio Google e Entra.</p>
        </section>
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Envio de e-mail</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {campo("SMTP_HOST", "Servidor SMTP", { placeholder: "smtp.gmail.com" })}
            {campo("SMTP_PORT", "Porta", { placeholder: "587", inputMode: "numeric" })}
            {campo("SMTP_USER", "Usuário")}
            {segredo("SMTP_SENHA", "Senha")}
          </div>
          {campo("SMTP_DE", "Remetente (opcional)")}
        </section>
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Assistente São Piozinho (Gemini)</h2>
          {segredo("GEMINI_API_KEY", "Chave da API (Google AI Studio)")}
          {campo("GEMINI_MODELO", "Modelo (vazio usa o padrão)", { placeholder: MODELO_PADRAO })}
          <p className={nota}>No plano gratuito, o Google pode usar e revisar o que é enviado. Só vai a pergunta, com os nomes trocados;
            os dados do banco não saem do sistema. Depois, dê a permissão “Perguntar ao São Piozinho” nos perfis (só maiores de 18).</p>
        </section>
        <section className="card p-4 space-y-3">
          <h2 className="font-medium text-[var(--ink)]">Confirme que é você</h2>
          <p className={nota}>Estas opções decidem quem consegue entrar no sistema.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={rotulo}>Sua senha<input name="senha" type="password" required autoComplete="current-password" className="input mt-1" /></label>
            <label className={rotulo}>Código (se usa duas etapas)<input name="codigo" autoComplete="one-time-code" maxLength={20} className="input mt-1" /></label>
          </div>
          <button className="btn-primary px-4 py-2 text-sm">Salvar</button>
        </section>
      </form>
    </main>
  );
}
