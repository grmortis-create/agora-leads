// Sending one outbox message: e-mail through SMTP, every other channel is "sent by hand" and only logged.
import { db, getLead, getMessage, updateMessage, updateLead, logActivity, nowIso } from '../db.js';
import { emit } from '../events.js';
import { sendEmail } from './mailer.js';
import { isEmailBlocked, readyToContact } from '../lib/identity.js';

const EARLY = ['new', 'qualified'];

// After any outgoing contact: last_contact_at, and move early leads to "contacted".
export function markContacted(leadId) {
  const lead = getLead(leadId);
  if (!lead) return null;
  const patch = { last_contact_at: nowIso() };
  if (EARLY.includes(lead.status)) patch.status = 'contacted';
  const updated = updateLead(leadId, patch);
  if (patch.status) logActivity(leadId, { type: 'status', body: `${lead.status} → contacted`, meta: { from: lead.status, to: 'contacted' } });
  return updated;
}

// The message this follow-up answers (for e-mail threading).
function threadHeaders(msg) {
  if (!msg.step) return {};
  const prev = db
    .prepare("SELECT message_id FROM messages WHERE lead_id=? AND channel='email' AND status='sent' AND message_id IS NOT NULL AND id<>? ORDER BY sent_at ASC")
    .all(msg.lead_id, msg.id)
    .map((r) => r.message_id);
  if (!prev.length) return {};
  return { inReplyTo: prev.at(-1), references: prev.join(' ') };
}

export async function sendMessage(id, { auto = false } = {}) {
  const msg = getMessage(id);
  if (!msg) throw Object.assign(new Error('Message not found'), { status: 404 });
  if (msg.status === 'sent') throw Object.assign(new Error('This message is already sent'), { status: 409 });
  if (msg.status === 'sending') throw Object.assign(new Error('This message is being sent now'), { status: 409 });
  const lead = getLead(msg.lead_id);
  if (!lead) throw Object.assign(new Error('Lead not found'), { status: 404 });
  if (lead.do_not_contact) {
    updateMessage(id, { status: 'cancelled', error: 'Lead is marked do-not-contact' });
    emit('message', { id, lead_id: lead.id, status: 'cancelled' });
    throw Object.assign(new Error('This lead is marked "do not contact"'), { status: 409 });
  }
  const ready = readyToContact(lead);
  if (msg.channel === 'email' && !ready.ok) {
    updateMessage(id, { status: 'cancelled', error: `Not sent: ${ready.why}` });
    emit('message', { id, lead_id: lead.id, status: 'cancelled' });
    throw Object.assign(new Error(`Not sent: ${ready.why}`), { status: 409 });
  }
  if (msg.channel === 'email' && isEmailBlocked(lead, msg.to_addr)) {
    updateMessage(id, { status: 'cancelled', error: `No proof that ${msg.to_addr} belongs to this business` });
    emit('message', { id, lead_id: lead.id, status: 'cancelled' });
    throw Object.assign(new Error(`No proof that ${msg.to_addr} belongs to this business. Check it and add it by hand if it is correct.`), { status: 409 });
  }

  if (msg.channel !== 'email') {
    const sent = updateMessage(id, { status: 'sent', sent_at: nowIso(), error: null });
    logActivity(lead.id, {
      type: msg.channel === 'phone' ? 'call' : 'dm',
      channel: msg.channel,
      direction: 'out',
      subject: msg.subject,
      body: msg.body,
      meta: { message_row_id: id, template_id: msg.template_id, step: msg.step, manual: true },
    });
    const updated = markContacted(lead.id);
    emit('message', { id, lead_id: lead.id, status: 'sent' });
    emit('lead', { id: lead.id, action: 'updated', lead: updated });
    return { message: sent, lead: updated };
  }

  const to = msg.to_addr || lead.email;
  if (!to) throw Object.assign(new Error('This lead has no e-mail address'), { status: 400 });
  updateMessage(id, { status: 'sending', to_addr: to });
  emit('message', { id, lead_id: lead.id, status: 'sending' });
  try {
    const info = await sendEmail({ to, subject: msg.subject, text: msg.body, ...threadHeaders(msg) });
    const sent = updateMessage(id, { status: 'sent', sent_at: nowIso(), message_id: info.messageId, error: null, auto: auto || msg.auto });
    logActivity(lead.id, {
      type: msg.step ? 'followup' : 'email',
      channel: 'email',
      direction: 'out',
      subject: msg.subject,
      body: msg.body,
      meta: { message_row_id: id, message_id: info.messageId, to, template_id: msg.template_id, step: msg.step, auto },
    });
    const updated = markContacted(lead.id);
    emit('message', { id, lead_id: lead.id, status: 'sent' });
    emit('lead', { id: lead.id, action: 'updated', lead: updated });
    return { message: sent, lead: updated };
  } catch (e) {
    const failed = updateMessage(id, { status: 'failed', error: String(e.message || e) });
    emit('message', { id, lead_id: lead.id, status: 'failed' });
    if (auto) emit('toast', { level: 'error', text: `E-mail to ${lead.name} failed: ${e.message}` });
    throw Object.assign(new Error(`Sending failed: ${e.message}`), { status: 502, failedMessage: failed.id });
  }
}
