// SMTP sending with nodemailer. Plain text is the source; the HTML copy is built from it
// (outreach.email_design: 'sitecraft' = the designed Sitecraft e-mail, 'simple' = plain paragraphs).
import nodemailer from 'nodemailer';
import { getSettings } from '../settings.js';
import { sitecraftHtml } from './email-html.js';

let cached = { key: '', transport: null };

export function smtpConfigured(s = getSettings()) {
  return !!(s.smtp.host && s.smtp.user && s.smtp.pass);
}

function transport() {
  const { smtp } = getSettings();
  const key = JSON.stringify([smtp.host, smtp.port, smtp.secure, smtp.user, smtp.pass]);
  if (cached.key !== key) {
    cached.transport?.close?.();
    cached = {
      key,
      transport: nodemailer.createTransport({
        host: smtp.host,
        port: Number(smtp.port) || 465,
        secure: !!smtp.secure,
        auth: { user: smtp.user, pass: smtp.pass },
        connectionTimeout: 20000,
        greetingTimeout: 15000,
        socketTimeout: 30000,
      }),
    };
  }
  return cached.transport;
}

export function fromAddress() {
  const { smtp, profile } = getSettings();
  const email = smtp.from_email || smtp.user;
  const name = smtp.from_name || profile.my_name || profile.my_business || '';
  return name ? { name, address: email } : email;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function textToHtml(text) {
  const linked = esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  const paras = linked.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`);
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1f2937">${paras.join('')}</div>`;
}

// Returns { messageId, accepted, rejected }
export async function sendEmail({ to, subject, text, inReplyTo, references }) {
  if (!smtpConfigured()) throw new Error('SMTP is not configured. Open Settings → E-mail sending.');
  const from = fromAddress();
  const design = getSettings().outreach?.email_design || 'sitecraft';
  const replyAddr = typeof from === 'string' ? from : from.address;
  const info = await transport().sendMail({
    from,
    to,
    subject: subject || '',
    text,
    html: design === 'simple' ? textToHtml(text) : sitecraftHtml(text, { subject }),
    inReplyTo: inReplyTo || undefined,
    references: references || undefined,
    headers: { 'List-Unsubscribe': `<mailto:${replyAddr}?subject=unsubscribe>` },
  });
  if (info.rejected?.length && !info.accepted?.length) throw new Error(`Rejected by server: ${info.rejected.join(', ')}`);
  return { messageId: info.messageId, accepted: info.accepted, rejected: info.rejected };
}

export async function verifySmtp() {
  await transport().verify();
}
