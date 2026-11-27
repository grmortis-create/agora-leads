// Outbox API: messages (drafts, queue, sent), the auto-send switch, reply checks and the inbox.
import express from 'express';
import { db, nowIso, getLead, getMessage, insertMessage, updateMessage, rowToMessage, rowToActivity } from '../db.js';
import { getSettings, updateSettings } from '../settings.js';
import { emit } from '../events.js';
import { sendMessage } from '../outreach/send.js';
import { outboxStatus, emitOutbox, resetSendDelay } from '../outreach/scheduler.js';
import { checkReplies } from '../outreach/imap.js';
import { sitecraftHtml } from '../outreach/email-html.js';
import { MESSAGE_STATUSES } from '../../shared/constants.js';

const r = express.Router();
const httpError = (status, message) => Object.assign(new Error(message), { status });
const list = (v) => (v == null || v === '' ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean));

r.get('/messages', (req, res) => {
  const where = [];
  const args = [];
  const statuses = list(req.query.status);
  if (statuses.length) { where.push(`m.status IN (${statuses.map(() => '?').join(',')})`); args.push(...statuses); }
  const channels = list(req.query.channel);
  if (channels.length) { where.push(`m.channel IN (${channels.map(() => '?').join(',')})`); args.push(...channels); }
  if (req.query.lead_id) { where.push('m.lead_id = ?'); args.push(Number(req.query.lead_id)); }
  // Only the messages of leads with this tag (for example one outreach round).
  if (req.query.tag) { where.push('EXISTS (SELECT 1 FROM json_each(l.tags_json) t WHERE t.value = ?)'); args.push(String(req.query.tag)); }
  if (req.query.q) {
    const like = `%${req.query.q}%`;
    where.push('(l.name LIKE ? OR m.subject LIKE ? OR m.body LIKE ? OR m.to_addr LIKE ?)');
    args.push(like, like, like, like);
  }
  const sql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const sentView = statuses.length && statuses.every((s) => s === 'sent');
  const order = sentView ? 'm.sent_at DESC' : 'COALESCE(m.scheduled_at, m.created_at) ASC';
  const total = db.prepare(`SELECT COUNT(*) n FROM messages m JOIN leads l ON l.id=m.lead_id ${sql}`).get(...args).n;
  const items = db
    .prepare(
      `SELECT m.*, l.name lead_name, l.status lead_status, l.category lead_category, l.city lead_city, l.instagram lead_instagram,
              l.facebook lead_facebook, l.tiktok lead_tiktok, l.phone lead_phone, l.whatsapp lead_whatsapp, l.email lead_email
       FROM messages m JOIN leads l ON l.id=m.lead_id ${sql} ORDER BY ${order}, m.id DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, limit, (page - 1) * limit)
    .map(rowToMessage);
  res.json({ items, total, page, limit });
});

// How an e-mail looks in the inbox of the client (the designed HTML copy). Open it in the browser.
r.get('/messages/:id/html', (req, res) => {
  const m = getMessage(req.params.id);
  if (!m) throw httpError(404, 'Message not found');
  res.type('html').send(sitecraftHtml(m.body, { subject: m.subject || '' }));
});

r.post('/messages', (req, res) => {
  const b = req.body || {};
  const lead = getLead(b.lead_id);
  if (!lead) throw httpError(404, 'Lead not found');
  if (lead.do_not_contact) throw httpError(409, 'This lead is marked "do not contact"');
  if (!b.body?.trim()) throw httpError(400, 'The message is empty');
  const status = b.status === 'queued' ? 'queued' : 'draft';
  const channel = b.channel || 'email';
  const to = b.to_addr ?? (channel === 'email' ? lead.email : channel === 'instagram' ? lead.instagram : channel === 'tiktok' ? lead.tiktok : channel === 'facebook' ? lead.facebook : lead.whatsapp || lead.phone);
  const message = insertMessage({ ...b, lead_id: lead.id, channel, to_addr: to, status });
  emit('message', { id: message.id, lead_id: lead.id, status });
  emitOutbox();
  res.status(201).json({ message });
});

r.patch('/messages/:id', (req, res) => {
  const msg = getMessage(req.params.id);
  if (!msg) throw httpError(404, 'Message not found');
  const b = { ...(req.body || {}) };
  if (b.status && !MESSAGE_STATUSES.includes(b.status)) throw httpError(400, 'Unknown status');
  if (b.status && ['sent', 'sending'].includes(b.status)) throw httpError(400, 'Use the send action to send a message');
  if (msg.status === 'sent' && (b.body !== undefined || b.subject !== undefined)) throw httpError(409, 'A sent message cannot be edited');
  const message = updateMessage(msg.id, b);
  emit('message', { id: msg.id, lead_id: msg.lead_id, status: message.status });
  emitOutbox();
  res.json({ message });
});

r.delete('/messages/:id', (req, res) => {
  const msg = getMessage(req.params.id);
  db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);
  if (msg) emit('message', { id: msg.id, lead_id: msg.lead_id, status: 'deleted' });
  emitOutbox();
  res.json({ ok: true });
});

// Manual "send now". E-mail goes out through SMTP even when auto-send is OFF.
r.post('/messages/:id/send', async (req, res) => {
  const out = await sendMessage(Number(req.params.id), { auto: false });
  emitOutbox();
  res.json(out);
});

r.post('/messages/approve', (req, res) => {
  const { ids, all } = req.body || {};
  let changes = 0;
  if (all) {
    changes = db.prepare("UPDATE messages SET status='queued', updated_at=? WHERE status='draft'").run(nowIso()).changes;
  } else if (ids?.length) {
    const idList = ids.map(Number);
    changes = db.prepare(`UPDATE messages SET status='queued', updated_at=? WHERE status='draft' AND id IN (${idList.map(() => '?').join(',')})`).run(nowIso(), ...idList).changes;
  }
  emit('message', { status: 'queued', bulk: true });
  emitOutbox();
  res.json({ affected: Number(changes) });
});

r.post('/messages/cancel', (req, res) => {
  const { ids, all_queued } = req.body || {};
  let changes = 0;
  if (all_queued) {
    changes = db.prepare("UPDATE messages SET status='cancelled', updated_at=? WHERE status='queued'").run(nowIso()).changes;
  } else if (ids?.length) {
    const idList = ids.map(Number);
    changes = db.prepare(`UPDATE messages SET status='cancelled', updated_at=? WHERE status IN ('draft','queued','failed') AND id IN (${idList.map(() => '?').join(',')})`).run(nowIso(), ...idList).changes;
  }
  emit('message', { status: 'cancelled', bulk: true });
  emitOutbox();
  res.json({ affected: Number(changes) });
});

r.get('/outbox/status', (req, res) => res.json(outboxStatus()));

r.post('/outbox/toggle', (req, res) => {
  const on = !!req.body?.auto_send;
  updateSettings({ outreach: { auto_send: on } });
  if (on) resetSendDelay();
  const status = outboxStatus();
  emit('outbox', status);
  emit('toast', { level: on ? 'success' : 'info', text: on ? 'Auto-send is ON. Queued e-mails go out inside the sending window.' : 'Auto-send is OFF. Nothing is sent automatically.' });
  res.json(status);
});

// Shows a test Windows notification on this PC.
r.post('/outbox/test-notification', async (req, res) => {
  const { notifyDesktop } = await import('../lib/desktop-notify.js');
  res.json(await notifyDesktop({ title: 'Agora Leads: δοκιμή ειδοποίησης', body: 'Έτσι θα βλέπετε κάθε νέα απάντηση σε e-mail. Πατήστε εδώ για το Inbox.' }));
});

r.post('/outbox/check-replies', async (req, res) => {
  const out = await checkReplies({ force: true });
  emitOutbox();
  res.json(out);
});

r.get('/inbox', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const total = db.prepare("SELECT COUNT(*) n FROM activities WHERE type='reply' AND direction='in'").get().n;
  const items = db
    .prepare(
      `SELECT a.*, l.name lead_name, l.status lead_status, l.category lead_category, l.city lead_city
       FROM activities a JOIN leads l ON l.id=a.lead_id
       WHERE a.type='reply' AND a.direction='in' ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
    )
    .all(limit, (page - 1) * limit)
    .map((a) => {
      const act = rowToActivity(a);
      return { ...act, lead_name: a.lead_name, lead_status: a.lead_status, lead_category: a.lead_category, lead_city: a.lead_city, classification: act.meta?.classification || null };
    });
  res.json({ items, total, page, limit });
});

export default r;
