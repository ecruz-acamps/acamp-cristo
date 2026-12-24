// Login por OpenID Connect (Google Workspace e Microsoft Entra ID), fluxo de código com PKCE.
import { createHash, randomBytes } from "node:crypto";

const GUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Provedores com tudo preenchido no .env. */
export function provedores(env = process.env) {
  const lista = [];
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
    lista.push({
      id: "google", nome: "Google", clienteId: env.GOOGLE_CLIENT_ID, segredo: env.GOOGLE_CLIENT_SECRET,
      dominio: (env.GOOGLE_DOMINIO ?? "").trim().toLowerCase(),
      autorizar: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token",
      emissor: "https://accounts.google.com",
    });
  // só um locatário específico: "common" deixaria qualquer organização do mundo afirmar um e-mail
  const t = (env.ENTRA_TENANT_ID ?? "").trim().toLowerCase();
  if (GUID.test(t) && env.ENTRA_CLIENT_ID && env.ENTRA_CLIENT_SECRET)
    lista.push({
      id: "microsoft", nome: "Microsoft", clienteId: env.ENTRA_CLIENT_ID, segredo: env.ENTRA_CLIENT_SECRET, locatario: t,
      autorizar: `https://login.microsoftonline.com/${t}/oauth2/v2.0/authorize`,
      token: `https://login.microsoftonline.com/${t}/oauth2/v2.0/token`,
      emissor: `https://login.microsoftonline.com/${t}/v2.0`,
    });
  return lista;
}

/** Endereço de retorno cadastrado no provedor. Sem HTTPS (fora da própria máquina) não há login externo. */
export function enderecoRetorno(id, env = process.env) {
  const base = (env.URL_PUBLICA ?? "").trim().replace(/\/+$/, "");
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) return null;
  return `${base}/api/sso/${id}/retorno`;
}

/** Administradores só pelo provedor. Exige conta de emergência, para ninguém ficar do lado de fora. */
export function exigeExterno(email, administra, env = process.env) {
  const emergencia = (env.CONTA_EMERGENCIA ?? "").trim().toLowerCase();
  return env.SSO_OBRIGATORIO_ADMIN === "1" && !!emergencia && email !== emergencia && administra
    && provedores(env).some((p) => enderecoRetorno(p.id, env));
}

const aleatorio = () => randomBytes(32).toString("base64url");

export function iniciar(p, retorno) {
  const guardar = { estado: aleatorio(), nonce: aleatorio(), verificador: aleatorio() };
  const q = new URLSearchParams({
    client_id: p.clienteId, redirect_uri: retorno, response_type: "code", scope: "openid email profile",
    state: guardar.estado, nonce: guardar.nonce, prompt: "select_account",
    code_challenge: createHash("sha256").update(guardar.verificador).digest("base64url"), code_challenge_method: "S256",
  });
  if (p.dominio) q.set("hd", p.dominio);
  return { url: `${p.autorizar}?${q}`, guardar };
}

/** Confere o conteúdo do id_token e devolve { sujeito, email }. Lança erro em qualquer divergência. */
export function conferir(p, c, nonce, agora = Date.now()) {
  const falha = (m) => { throw new Error(`Login externo recusado: ${m}.`); };
  if (c.iss !== p.emissor) falha("emissor");
  if (![c.aud].flat().includes(p.clienteId)) falha("destinatário");
  if (!(c.exp * 1000 > agora)) falha("expirado");
  if (!nonce || c.nonce !== nonce) falha("nonce");
  if (!c.sub) falha("sem identificador");
  let email;
  if (p.id === "microsoft") {
    if (c.tid !== p.locatario) falha("outra organização");
    // o nome de entrada (UPN) é de domínio verificado; o campo "email" do Entra pode ser editado à vontade
    email = c.preferred_username;
  } else {
    email = c.email;
    if (c.email_verified !== true) falha("e-mail não verificado");
    // o Google só responde pelo e-mail em contas Gmail ou de organização (hd)
    if (p.dominio ? c.hd !== p.dominio : !c.hd && !String(email).endsWith("@gmail.com")) falha("domínio não permitido");
  }
  email = String(email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) falha("sem e-mail");
  return { sujeito: String(c.sub), email };
}

/** Troca o código pelo id_token direto no provedor (por TLS, o que dispensa conferir a assinatura: OIDC 3.1.3.7). */
export async function concluir(p, { codigo, retorno, verificador, nonce }, buscar = fetch) {
  const r = await buscar(p.token, {
    method: "POST", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code: codigo, redirect_uri: retorno, client_id: p.clienteId,
      client_secret: p.segredo, code_verifier: verificador,
    }),
  });
  if (!r.ok) throw new Error(`O provedor recusou o código (${r.status}).`);
  const { id_token } = await r.json();
  const meio = String(id_token ?? "").split(".")[1];
  if (!meio) throw new Error("O provedor não devolveu o id_token.");
  return conferir(p, JSON.parse(Buffer.from(meio, "base64url").toString("utf8")), nonce);
}
