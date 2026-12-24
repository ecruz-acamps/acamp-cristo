// Avisos no celular. O texto nunca leva dado pessoal (aparece na tela bloqueada).
import { generateVAPIDKeys, sendNotification } from "web-push";

// o endereço vem do aparelho: aceitar qualquer um deixaria alguém fazer o servidor chamar endereços internos
const HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export function endpointValido(endpoint) {
  try {
    const u = new URL(String(endpoint ?? ""));
    return u.protocol === "https:" && !u.port && !u.username && !u.password && String(endpoint).length <= 1000 && HOSTS.some((r) => r.test(u.hostname));
  } catch { return false; }
}
const B64 = /^[A-Za-z0-9_-]{10,200}={0,2}$/;
export const chavesValidas = (p256dh, auth) => B64.test(p256dh ?? "") && B64.test(auth ?? "");

export async function chavesPush(sql) {
  const n = generateVAPIDKeys();
  const [r] = await sql`select * from app.push_chaves_obter(${n.publicKey}, ${n.privateKey})`;
  return r;
}

export async function avisarFicha(sql, ficha, enviar = sendNotification) {
  const aparelhos = await sql`select * from app.push_destinos(${ficha})`;
  if (!aparelhos.length) return 0;
  const k = await chavesPush(sql);
  const url = process.env.URL_PUBLICA ?? "";
  const vapidDetails = { subject: url.startsWith("https://") ? url : "mailto:nao-responda@localhost", publicKey: k.publica, privateKey: k.privada };
  let ok = 0;
  for (const a of aparelhos) {
    let sumiu = !endpointValido(a.endpoint), entregue = false;
    if (!sumiu) try {
      await enviar({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
        JSON.stringify({ titulo: a.nome, texto: "Há uma novidade na sua pré-ficha. Toque para ver.", url: `/${a.slug}/minha-conta` }), { TTL: 86400, vapidDetails });
      entregue = true; ok++;
    } catch (e) {
      sumiu = e?.statusCode === 404 || e?.statusCode === 410;
      console.warn("Aviso no celular não entregue:", e?.statusCode ?? e?.message);
    }
    await sql`select app.push_resultado(${a.id}, ${entregue}, ${sumiu})`;
  }
  return ok;
}
