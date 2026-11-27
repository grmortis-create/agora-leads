// Background worker: sends queued e-mails (only when auto-send is ON, inside the sending window,
// under the daily limit, with a random delay between mails), creates follow-ups, checks for replies.
import { db, getLead, getTemplate, insertMessage, nowIso } from '../db.js';
import { getSettings } from '../settings.js';
import { emit } from '../events.js';
import { smtpConfigured } from './mailer.js';
import { sendMessage } from './send.js';
import { checkReplies, imapConfigured, imapState } from './imap.js';

const TICK_MS = 20000;
const state = { nextSendAt: 0, sending: false, lastFollowUpScan: 0, lastImap: 0 };

// ---------- time helpers (Europe/Athens by default) ----------

function localParts(date, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[parts.weekday];
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute), dow };
}

export const localDate = (iso, timeZone = getSettings().outreach.timezone || 'Europe/Athens') => localParts(new Date(iso), timeZone).date;

const toMin = (hhmm) => {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function inWindow(o = getSettings().outreach, at = new Date()) {
  const p = localParts(at, o.timezone || 'Europe/Athens');
  const days = (o.days || []).map((d) => Number(d) % 7); // 7 and 0 both mean Sunday
  if (days.length && !days.includes(p.dow)) return false;
  const start = toMin(o.window_start);
  const end = toMin(o.window_end);
  return start <= end ? p.minutes >= start && p.minutes < end : p.minutes >= start || p.minutes < end;
}

// Start of "today" in the outreach timezone, as a UTC ISO string.
function startOfLocalDayIso(timeZone) {
  const now = new Date();
  const p = localParts(now, timeZone);
  return new Date(now.getTime() - p.minutes * 60000 - now.getUTCSeconds() * 1000 - now.getUTCMilliseconds()).toISOString();
}

export function sentToday() {
  const tz = getSettings().outreach.timezone || 'Europe/Athens';
  return db.prepare("SELECT COUNT(*) n FROM messages WHERE channel='email' AND status='sent' AND sent_at >= ?").get(startOfLocalDayIso(tz)).n;
}

// ---------- status for the UI ----------

export function outboxStatus() {
  const s = getSettings();
  const o = s.outreach;
  const count = (st) => db.prepare('SELECT COUNT(*) n FROM messages WHERE status=?').get(st).n;
  const queuedEmail = db.prepare("SELECT COUNT(*) n FROM messages WHERE status='queued' AND channel='email'").get().n;
  let nextSendAt = null;
  if (o.auto_send && queuedEmail && smtpConfigured(s)) {
    nextSendAt = new Date(Math.max(Date.now(), state.nextSendAt || 0)).toISOString();
  }
  return {
    auto_send: !!o.auto_send,
    require_approval: !!o.require_approval,
    sent_today: sentToday(),
    daily_limit: Number(o.daily_limit) || 0,
    in_window: inWindow(o),
    window: { start: o.window_start, end: o.window_end, days: o.days, timezone: o.timezone },
    next_send_at: nextSendAt,
    queued: count('queued'),
    queued_email: queuedEmail,
    drafts: count('draft'),
    failed: count('failed'),
    smtp_configured: smtpConfigured(s),
    imap_configured: imapConfigured(s),
    imap_last_check: imapState.last_check,
    imap_error: imapState.error,
  };
}

export const emitOutbox = () => emit('outbox', outboxStatus());

// ---------- sending ----------

const randomDelayMs = (o) => {
  const min = Math.max(30, Number(o.min_delay_sec) || 180);
  const max = Math.max(min, Number(o.max_delay_sec) || min);
  return (min + Math.random() * (max - min)) * 1000;
};

async function sendNext() {
  const s = getSettings();
  const o = s.outreach;
  if (!o.auto_send || state.sending || !smtpConfigured(s)) return;
  if (Date.now() < state.nextSendAt) return;
  if (!inWindow(o)) return;
  if (sentToday() >= (Number(o.daily_limit) || 0)) return;

  const msg = db
    .prepare(
      `SELECT m.id FROM messages m JOIN leads l ON l.id=m.lead_id
       WHERE m.status='queued' AND m.channel='email' AND l.do_not_contact=0
         AND (m.scheduled_at IS NULL OR m.scheduled_at <= ?)
       ORDER BY m.step ASC, COALESCE(m.scheduled_at, m.created_at) ASC LIMIT 1`,
    )
    .get(nowIso());
  if (!msg) return;

  state.sending = true;
  try {
    await sendMessage(msg.id, { auto: true });
  } catch (e) {
    console.warn(`[outbox] message ${msg.id}: ${e.message}`);
  } finally {
    state.sending = false;
    state.nextSendAt = Date.now() + randomDelayMs(o);
    emitOutbox();
  }
}

// ---------- follow-ups ----------

function fill(text, vars) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? '').toString());
}

async function renderFollowUp(lead, template, s) {
  try {
    const { generatePitch } = await import('../lib/pitch.js');
    const r = await generatePitch({ lead, channel: 'email', template, mode: 'template' });
    return r.body;
  } catch {
    const p = s.profile;
    return fill(template.body, { ...lead, greeting: 'Καλημέρα σας', my_name: p.my_name, my_business: p.my_business, my_phone: p.my_phone, my_email: p.my_email, portfolio_url: p.portfolio_url, portfolio_examples: p.portfolio_examples, issues: '' });
  }
}

async function createFollowUps() {
  const s = getSettings();
  const o = s.outreach;
  if (!o.follow_up) return;
  const maxSteps = Math.max(0, Number(o.max_follow_ups) || 0);
  if (!maxSteps) return;
  const cutoff = new Date(Date.now() - (Number(o.follow_up_days) || 4) * 86400000).toISOString();

  // Leads still waiting for an answer whose last sent e-mail is older than the cutoff.
  const rows = db
    .prepare(
      `SELECT m.lead_id, MAX(m.step) step, MAX(m.sent_at) last_sent,
              (SELECT subject FROM messages x WHERE x.lead_id=m.lead_id AND x.channel='email' AND x.status='sent' ORDER BY x.sent_at ASC LIMIT 1) first_subject
       FROM messages m JOIN leads l ON l.id=m.lead_id
       WHERE m.channel='email' AND m.status='sent' AND l.status='contacted' AND l.do_not_contact=0 AND l.last_reply_at IS NULL
       GROUP BY m.lead_id
       HAVING MAX(m.sent_at) < ? AND MAX(m.step) < ?`,
    )
    .all(cutoff, maxSteps);
  if (!rows.length) return;

  // The follow-up in the language of the lead: English for leads abroad (extra.market, e.g. "uk"), Greek otherwise.
  const pick = (lang) => db.prepare("SELECT id FROM templates WHERE kind='followup' AND channel='email' AND COALESCE(language,'el')=? ORDER BY id LIMIT 1").get(lang)
    || db.prepare("SELECT id FROM templates WHERE kind='followup' AND channel='email' ORDER BY id LIMIT 1").get();
  if (!pick('el')) return;

  let created = 0;
  for (const r of rows) {
    const pending = db.prepare("SELECT 1 FROM messages WHERE lead_id=? AND status IN ('draft','queued','sending')").get(r.lead_id);
    if (pending) continue;
    const lead = getLead(r.lead_id);
    if (!lead?.email) continue;
    const abroad = lead.extra?.market && lead.extra.market !== 'gr';
    const template = getTemplate(pick(abroad ? 'en' : 'el').id);
    const body = abroad ? fill(template.body, lead) : await renderFollowUp(lead, template, s);
    const subject = r.first_subject ? (/^re:/i.test(r.first_subject) ? r.first_subject : `Re: ${r.first_subject}`) : fill(template.subject, lead);
    const m = insertMessage({
      lead_id: lead.id,
      channel: 'email',
      to_addr: lead.email,
      subject,
      body,
      status: o.require_approval ? 'draft' : 'queued',
      step: (r.step || 0) + 1,
      template_id: template.id,
      provider: 'template',
      auto: true,
    });
    emit('message', { id: m.id, lead_id: lead.id, status: m.status });
    created++;
  }
  if (created) {
    emit('toast', { level: 'info', text: `${created} follow-up ${created === 1 ? 'e-mail' : 'e-mails'} ${o.require_approval ? 'waiting for your approval in Outbox → Drafts' : 'queued'}` });
    emitOutbox();
  }
}

// ---------- loop ----------

async function tick() {
  try {
    await sendNext();
    if (Date.now() - state.lastFollowUpScan > 10 * 60000) {
      state.lastFollowUpScan = Date.now();
      await createFollowUps();
    }
    const s = getSettings();
    const every = Math.max(1, Number(s.imap.poll_minutes) || 5) * 60000;
    if (imapConfigured(s) && Date.now() - state.lastImap > every) {
      state.lastImap = Date.now();
      await checkReplies().catch((e) => console.warn('[imap]', e.message));
      emitOutbox();
    }
  } catch (e) {
    console.error('[scheduler]', e);
  }
}

let timer = null;
export function startScheduler() {
  if (timer) return;
  state.lastFollowUpScan = Date.now() - 9 * 60000; // first follow-up scan about 1 minute after start
  timer = setInterval(tick, TICK_MS);
  setTimeout(tick, 3000);
}

// Called when auto-send is switched on, so the first mail does not wait for the random delay.
export function resetSendDelay() {
  state.nextSendAt = 0;
}
