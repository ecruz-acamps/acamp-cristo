// Envio de e-mail por SMTP. Sem servidor de envio e endereço público configurados, o recurso fica desligado.
import nodemailer from "nodemailer";

/** O endereço dos links vem da configuração, nunca do cabeçalho do pedido (que o visitante controla). */
export const urlPublica = () => (/^https?:\/\/[^\s/]+/.test(process.env.URL_PUBLICA ?? "") ? process.env.URL_PUBLICA.replace(/\/+$/, "") : null);
export const emailLigado = () => !!(process.env.SMTP_HOST && urlPublica());

export async function enviarEmail({ para, assunto, texto }) {
  const porta = Number(process.env.SMTP_PORT || 587);
  const usuario = process.env.SMTP_USER;
  const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: porta, secure: porta === 465,
    requireTLS: porta !== 465 && process.env.SMTP_SEM_TLS !== "1",
    auth: usuario ? { user: usuario, pass: process.env.SMTP_SENHA } : undefined, connectionTimeout: 15000 });
  await t.sendMail({ from: process.env.SMTP_DE || usuario, to: para, subject: assunto, text: texto });
}
