// Reply detection: reads the INBOX (read-only) and matches new mail to leads by sender
// address or by In-Reply-To / References to a message we sent.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { db, getLead, updateLead, logActivity, nowIso, parseJson } from '../db.js';
import { getSettings } from '../settings.js';
import { emit } from '../events.js';
import { notifyDesktop } from '../lib/desktop-notify.js';

export const imapState = { last_check: null, error: null, running: false };
let current = null; // the check in progress (a second caller waits for it)

export function imapConfigured(s = getSettings()) {
  return !!(s.imap.enabled && s.imap.host && s.imap.user && s.imap.pass);
}

function client() {
  const { imap } = getSettings();
  return new ImapFlow({
    host: imap.host,
    port: Number(imap.port) || 993,
    secure: imap.secure !== false,
    auth: { user: imap.user, pass: imap.pass },
    logger: false,
    socketTimeout: 60000,
  });
}

const loadState = () => parseJson(db.prepare("SELECT value FROM settings WHERE key='imap_state'").get()?.value, {});
const saveState = (st) =>
  db.prepare("INSERT INTO settings(key, value) VALUES ('imap_state', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(st));

// Remove the quoted earlier message from a reply.
export function stripQuoted(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out = [];
  for (const line of lines) {
    if (/^\s*>/.test(line)) break;
    if (/^(On|Στις|Στο|Le|Am)\s.+(wrote|έγραψε|a écrit|schrieb)\s*:?\s*$/i.test(line.trim())) break;
    if (/^-{2,}\s*(Original Message|Αρχικό μήνυμα)/i.test(line.trim())) break;
    if (/^(From|Από):\s/i.test(line.trim()) && out.length > 2) break;
    out.push(line);
  }
  return out.join('\n').trim() || String(text || '').trim();
}

function findLeadForMail({ from, inReplyTo, references }) {
  const ids = [inReplyTo, ...(references || '').split(/\s+/)].filter(Boolean);
  for (const mid of ids) {
    const r = db.prepare('SELECT lead_id FROM messages WHERE message_id=?').get(mid);
    if (r) return r.lead_id;
  }
  if (from) {
    const r = db.prepare('SELECT id FROM leads WHERE lower(email)=? ORDER BY last_contact_at DESC').get(from.toLowerCase());
    if (r) return r.id;
    // Same domain as a lead (e.g. info@ vs owner@), only for real business domains.
    const domain = from.split('@')[1]?.toLowerCase();
    if (domain && !/(gmail|yahoo|hotmail|outlook|live|icloud|otenet|windowslive|freemail|in\.gr|forthnet|hol\.gr)/.test(domain)) {
      const d = db.prepare('SELECT id FROM leads WHERE lower(email) LIKE ? AND last_contact_at IS NOT NULL').get(`%@${domain}`);
      if (d) return d.id;
    }
  }
  return null;
}

const isBounce = (from, subject) =>
  /mailer-daemon|postmaster/i.test(from || '') || /(undeliver|delivery status notification|mail delivery failed|returned mail|failure notice|δεν παραδόθηκε)/i.test(subject || '');

async function handleBounce(parsed) {
  const text = `${parsed.text || ''}`;
  const sentTo = db.prepare("SELECT DISTINCT m.lead_id, m.to_addr FROM messages m WHERE m.channel='email' AND m.status='sent' AND m.to_addr IS NOT NULL").all();
  for (const r of sentTo) {
    if (text.toLowerCase().includes(r.to_addr.toLowerCase())) {
      const lead = getLead(r.lead_id);
      const extra = { ...(lead.extra || {}), email_bounced: r.to_addr };
      updateLead(lead.id, { extra });
      logActivity(lead.id, { type: 'bounce', channel: 'email', direction: 'in', subject: parsed.subject, body: `The e-mail to ${r.to_addr} bounced (address does not exist or is blocked).` });
      emit('lead', { id: lead.id, action: 'updated' });
      emit('toast', { level: 'warn', text: `E-mail to ${lead.name} bounced (${r.to_addr})` });
      return true;
    }
  }
  return false;
}

async function classify(lead, subject, text) {
  try {
    const { classifyReply } = await import('../lib/pitch.js');
    return await classifyReply({ lead, subject, text });
  } catch (e) {
    console.warn('[imap] classify failed:', e.message);
    return null;
  }
}

async function handleReply(leadId, parsed, uid) {
  const messageId = parsed.messageId || `uid:${uid}`;
  const seen = db.prepare("SELECT 1 FROM activities WHERE type='reply' AND json_extract(meta_json,'$.message_id')=?").get(messageId);
  if (seen) return false;
  const lead = getLead(leadId);
  const from = parsed.from?.value?.[0]?.address || '';
  const body = stripQuoted(parsed.text || '').slice(0, 8000);
  const s = getSettings();

  let classification = null;
  if (s.outreach.auto_classify_replies) classification = await classify(lead, parsed.subject, body);

  logActivity(leadId, {
    type: 'reply',
    channel: 'email',
    direction: 'in',
    subject: parsed.subject || '',
    body,
    meta: { message_id: messageId, from, uid, classification },
    // Mail found by the first 14-day scan keeps its real date; new mail uses the time we saw it.
    created_at: parsed.date && Date.now() - parsed.date.getTime() > 10 * 60000 ? parsed.date.toISOString() : nowIso(),
  });

  const patch = { last_reply_at: nowIso() };
  if (['new', 'qualified', 'contacted'].includes(lead.status)) patch.status = 'replied';
  if (s.outreach.auto_apply_reply_status && classification?.suggested_status) patch.status = classification.suggested_status;
  if (s.outreach.auto_apply_reply_status && classification?.label === 'unsubscribe') patch.do_not_contact = true;
  const updated = updateLead(leadId, patch);
  if (patch.status && patch.status !== lead.status) {
    logActivity(leadId, { type: 'status', body: `${lead.status} → ${patch.status} (reply received)`, meta: { from: lead.status, to: patch.status } });
  }
  if (s.outreach.stop_on_reply || patch.do_not_contact) {
    db.prepare("UPDATE messages SET status='cancelled', error='Lead replied', updated_at=? WHERE lead_id=? AND status IN ('draft','queued')").run(nowIso(), leadId);
  }
  emit('lead', { id: leadId, action: 'updated', lead: updated });
  emit('reply', { lead_id: leadId, lead_name: lead.name, from, subject: parsed.subject || '', classification });
  // A Windows notification, also when Agora is not the open tab. Click -> the Inbox page.
  if (s.outreach.desktop_notify !== false) {
    notifyDesktop({ title: `Νέα απάντηση: ${lead.name}`, body: body || parsed.subject || from, url: 'http://127.0.0.1:5177/inbox' }).then((r) => { if (!r.ok) console.warn('[notify]', r.error); });
  }
  return true;
}

// Returns { checked, new_replies }
export async function checkReplies({ force = false } = {}) {
  const s = getSettings();
  if (!force && !imapConfigured(s)) return { checked: 0, new_replies: 0, skipped: 'IMAP is off' };
  if (!s.imap.host || !s.imap.user || !s.imap.pass) throw new Error('IMAP is not configured. Open Settings → Reply detection.');
  if (current) return current;
  current = runCheck(s).finally(() => { current = null; });
  return current;
}

async function runCheck(s) {
  imapState.running = true;
  const c = client();
  let checked = 0;
  let newReplies = 0;
  try {
    await c.connect();
    const lock = await c.getMailboxLock('INBOX', { readOnly: true });
    try {
      const st = loadState();
      const validity = String(c.mailbox.uidValidity);
      let range;
      if (st.uidvalidity === validity && st.last_uid) {
        range = `${st.last_uid + 1}:*`;
      } else {
        const since = new Date(Date.now() - 14 * 86400000);
        const uids = (await c.search({ since }, { uid: true })) || [];
        range = uids.length ? uids.join(',') : null;
      }
      let maxUid = st.uidvalidity === validity ? st.last_uid || 0 : 0;
      if (range) {
        for await (const m of c.fetch(range, { uid: true, envelope: true, source: { maxLength: 400000 } }, { uid: true })) {
          if (m.uid <= maxUid && st.uidvalidity === validity) continue;
          maxUid = Math.max(maxUid, m.uid);
          checked++;
          const from = m.envelope?.from?.[0]?.address || '';
          const subject = m.envelope?.subject || '';
          const mine = [s.smtp.user, s.smtp.from_email, s.imap.user].filter(Boolean).map((x) => x.toLowerCase());
          if (mine.includes(from.toLowerCase())) continue;
          const bounce = isBounce(from, subject);
          const inReplyTo = m.envelope?.inReplyTo || '';
          const leadId = bounce ? null : findLeadForMail({ from, inReplyTo });
          if (!bounce && !leadId) continue;
          const parsed = await simpleParser(m.source);
          if (bounce) {
            await handleBounce(parsed);
            continue;
          }
          const refs = Array.isArray(parsed.references) ? parsed.references.join(' ') : parsed.references || '';
          const lid = leadId || findLeadForMail({ from, inReplyTo: parsed.inReplyTo, references: refs });
          if (lid && (await handleReply(lid, parsed, m.uid))) newReplies++;
        }
      }
      saveState({ uidvalidity: validity, last_uid: maxUid });
    } finally {
      lock.release();
    }
    await c.logout();
    imapState.error = null;
  } catch (e) {
    imapState.error = String(e.responseText || e.message || e);
    try { c.close(); } catch { /* ignore */ }
    throw new Error(`IMAP check failed: ${imapState.error}`);
  } finally {
    imapState.running = false;
    imapState.last_check = nowIso();
  }
  if (newReplies) emit('toast', { level: 'success', text: `${newReplies} new ${newReplies === 1 ? 'reply' : 'replies'} received` });
  return { checked, new_replies: newReplies };
}

export async function testImap() {
  const c = client();
  await c.connect();
  try {
    const st = await c.status('INBOX', { messages: true });
    return { ok: true, mailbox: 'INBOX', messages: st.messages };
  } finally {
    await c.logout().catch(() => {});
  }
}
