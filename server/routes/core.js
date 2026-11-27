// Core API: leads, activities, stats, templates, settings, system, jobs.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  db, ROOT_DIR, DATA_DIR, nowIso, tx, getLead, insertLead, updateLead, findDuplicate, isSuppressed, suppressLead,
  mergeLeadFields, refreshScore, normalizeName, logActivity, rowToLead, rowToActivity, rowToMessage, rowToTemplate, getTemplate,
} from '../db.js';
import { getSettings, maskedSettings, updateSettings } from '../settings.js';
import { cityFromPhone } from '../lib/phonecity.js';
import { emit } from '../events.js';
import { startJob, getJob, listJobs, cancelJob, pool } from '../jobs.js';
import { STATUSES, STATUS_KEYS, OPEN_STATUSES } from '../../shared/constants.js';
import { verifySmtp, sendEmail, smtpConfigured } from '../outreach/mailer.js';
import { testImap } from '../outreach/imap.js';
import { emitOutbox, localDate } from '../outreach/scheduler.js';

const r = express.Router();
const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });
const UNSURE_CITY_SOURCES = ['instagram', 'tiktok', 'facebook', 'ai'];
const list = (v) => (v == null || v === '' ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean));

// Lazy imports: these modules belong to the intelligence layer.
const audit = () => import('../lib/audit.js');
const enrich = () => import('../lib/enrich.js');

// ---------------------------------------------------------------- leads: filters

function leadFilter(q) {
  const where = [];
  const args = [];
  const inList = (col, vals) => {
    if (!vals.length) return;
    where.push(`${col} IN (${vals.map(() => '?').join(',')})`);
    args.push(...vals);
  };
  if (q.q) {
    const like = `%${String(q.q).trim()}%`;
    where.push('(name LIKE ? OR city LIKE ? OR area LIKE ? OR email LIKE ? OR instagram LIKE ? OR phone LIKE ? OR category LIKE ? OR contact_person LIKE ? OR notes LIKE ? OR website LIKE ?)');
    args.push(like, like, like, like, like, like, like, like, like, like);
  }
  inList('status', list(q.status));
  inList('website_status', list(q.website_status));
  inList('source', list(q.source));
  inList('category', list(q.category));
  inList('city', list(q.city));
  for (const h of list(q.has)) {
    if (['email', 'instagram', 'phone', 'facebook', 'tiktok', 'website', 'whatsapp'].includes(h)) where.push(`(${h} IS NOT NULL AND ${h} <> '')`);
  }
  if (q.min_score) { where.push('score >= ?'); args.push(Number(q.min_score)); }
  for (const t of list(q.tag)) { where.push('tags_json LIKE ?'); args.push(`%${JSON.stringify(t)}%`); }
  if (q.dnc === '1') where.push('do_not_contact = 1');
  else if (q.dnc !== 'all') where.push('do_not_contact = 0');
  if (q.ids) inList('id', list(q.ids).map(Number));
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', args };
}

const SORTS = {
  score: 'score ASC', '-score': 'score DESC', name: 'name COLLATE NOCASE ASC', '-name': 'name COLLATE NOCASE DESC',
  created_at: 'created_at ASC', '-created_at': 'created_at DESC', '-last_contact_at': 'last_contact_at DESC NULLS LAST',
  last_contact_at: 'last_contact_at ASC NULLS LAST', '-updated_at': 'updated_at DESC', next_action_at: 'next_action_at ASC NULLS LAST',
  status: 'status ASC', city: 'city COLLATE NOCASE ASC',
  // Kanban: every lead past "new" first (so the limit never hides them), best scores first in new/qualified.
  pipeline: "CASE WHEN status='new' THEN 1 ELSE 0 END ASC, CASE WHEN status IN ('new','qualified') THEN score END DESC, updated_at DESC",
};

r.get('/leads', (req, res) => {
  const { sql, args } = leadFilter(req.query);
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const order = SORTS[req.query.sort] || SORTS['-score'];
  const total = db.prepare(`SELECT COUNT(*) n FROM leads ${sql}`).get(...args).n;
  const rows = db
    .prepare(
      `SELECT leads.*,
        (SELECT COUNT(*) FROM messages m WHERE m.lead_id=leads.id) message_count,
        (SELECT MAX(a.created_at) FROM activities a WHERE a.lead_id=leads.id AND a.type NOT IN ('created','audit','enrich')) last_activity_at
       FROM leads ${sql} ORDER BY ${order}, id DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, limit, (page - 1) * limit);
  res.json({ items: rows.map((row) => ({ ...rowToLead(row), message_count: row.message_count, last_activity_at: row.last_activity_at })), total, page, limit });
});

r.get('/leads/facets', (req, res) => {
  const facet = (col) => db.prepare(`SELECT ${col} value, COUNT(*) count FROM leads WHERE ${col} IS NOT NULL AND ${col} <> '' GROUP BY ${col} ORDER BY count DESC LIMIT 200`).all();
  const tags = {};
  for (const row of db.prepare("SELECT tags_json FROM leads WHERE tags_json IS NOT NULL AND tags_json <> '[]'").all()) {
    try { for (const t of JSON.parse(row.tags_json)) tags[t] = (tags[t] || 0) + 1; } catch { /* skip */ }
  }
  res.json({
    categories: facet('category'),
    cities: facet('city'),
    sources: facet('source'),
    statuses: facet('status'),
    website_statuses: facet('website_status'),
    tags: Object.entries(tags).map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count),
  });
});

r.get('/leads/map', (req, res) => {
  const { sql, args } = leadFilter({ dnc: 'all', ...req.query });
  const extra = sql ? `${sql} AND lat IS NOT NULL AND lon IS NOT NULL` : 'WHERE lat IS NOT NULL AND lon IS NOT NULL';
  res.json(db.prepare(`SELECT id, name, lat, lon, status, website_status, category, score, city, do_not_contact FROM leads ${extra} LIMIT 5000`).all(...args));
});

const CSV_COLUMNS = [
  'id', 'name', 'category', 'status', 'website_status', 'score', 'city', 'area', 'address', 'postcode', 'phone', 'email', 'website',
  'instagram', 'facebook', 'tiktok', 'whatsapp', 'google_maps_url', 'rating', 'reviews', 'followers', 'contact_person', 'deal_value',
  'monthly_value', 'last_contact_at', 'last_reply_at', 'next_action_at', 'source', 'tags', 'notes', 'created_at',
];
const csvCell = (v) => {
  if (v == null) return '';
  const s = Array.isArray(v) ? v.join('; ') : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

r.get('/leads/export.csv', (req, res) => {
  const { sql, args } = leadFilter(req.query);
  const rows = db.prepare(`SELECT * FROM leads ${sql} ORDER BY score DESC, id DESC`).all(...args).map(rowToLead);
  const lines = [CSV_COLUMNS.join(','), ...rows.map((l) => CSV_COLUMNS.map((c) => csvCell(l[c])).join(','))];
  res.setHeader('content-type', 'text/csv; charset=utf-8');
  res.setHeader('content-disposition', `attachment; filename="agora-leads-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + lines.join('\r\n'));
});

r.get('/leads/:id', (req, res) => {
  const lead = getLead(req.params.id);
  if (!lead) throw httpError(404, 'Lead not found');
  const activities = db.prepare('SELECT * FROM activities WHERE lead_id=? ORDER BY created_at DESC, id DESC').all(lead.id).map(rowToActivity);
  const messages = db.prepare('SELECT * FROM messages WHERE lead_id=? ORDER BY created_at DESC, id DESC').all(lead.id).map(rowToMessage);
  res.json({ lead, activities, messages });
});

r.post('/leads', (req, res) => {
  const body = req.body || {};
  if (!body.name?.trim()) throw httpError(400, 'Name is required');
  const dup = findDuplicate(body);
  if (dup) throw httpError(409, 'This business is already in your leads', { existing_id: dup });
  const lead = insertLead({ source: 'manual', ...body, do_not_contact: body.do_not_contact || isSuppressed(body) });
  emit('lead', { id: lead.id, action: 'created', lead });
  res.status(201).json({ lead });
});

function applyLeadPatch(id, body) {
  const before = getLead(id);
  if (!before) throw httpError(404, 'Lead not found');
  const patch = { ...body };
  delete patch.id;
  delete patch.created_at;
  if (patch.status !== undefined && !STATUS_KEYS.includes(patch.status)) throw httpError(400, `Unknown status "${patch.status}"`);
  if (patch.extra && typeof patch.extra === 'object') patch.extra = { ...(before.extra || {}), ...patch.extra };
  // A contact typed or cleared by the user is final: the check never overwrites it and never suggests it again.
  const typed = ['website', 'email', 'phone', 'whatsapp', 'instagram', 'facebook', 'tiktok'].filter((f) => f in patch && patch[f] !== before[f]);
  if (typed.length) {
    const extra = { ...(before.extra || {}), ...(patch.extra || {}) };
    const identity = { fields: {}, rejected: [], candidates: [], ...(extra.identity || {}) };
    identity.fields = { ...identity.fields };
    for (const f of typed) {
      identity.candidates = (identity.candidates || []).filter((c) => !(c.field === f && String(c.value) === String(patch[f])));
      identity.rejected = (identity.rejected || []).filter((c) => !(c.field === f && String(c.value) === String(patch[f])));
      if (patch[f]) identity.fields[f] = { value: patch[f], proof: 'manual' };
      else {
        delete identity.fields[f];
        if (before[f]) identity.rejected = [...identity.rejected, { field: f, value: before[f], why: 'Removed by you' }];
      }
    }
    extra.identity = identity;
    extra.found = (extra.found || []).map((x) => (typed.includes(x.field) && String(x.value) === String(patch[x.field]) ? { field: x.field, value: x.value, source: 'manual', verified: true, at: x.at } : x));
    patch.extra = extra;
  }
  let lead = updateLead(id, patch);
  if (patch.status && patch.status !== before.status) {
    logActivity(id, { type: 'status', body: `${before.status} → ${patch.status}`, meta: { from: before.status, to: patch.status } });
  }
  if (patch.do_not_contact === true && !before.do_not_contact) {
    suppressLead(lead);
    db.prepare("UPDATE messages SET status='cancelled', error='Lead is do-not-contact', updated_at=? WHERE lead_id=? AND status IN ('draft','queued')").run(nowIso(), id);
    logActivity(id, { type: 'status', body: 'Marked as do not contact' });
  }
  if (['website_status', 'website', 'email', 'phone', 'instagram', 'facebook', 'tiktok', 'reviews', 'followers', 'category', 'audit'].some((k) => k in patch)) {
    lead = refreshScore(id);
  }
  return lead;
}

r.patch('/leads/:id', (req, res) => {
  const lead = applyLeadPatch(Number(req.params.id), req.body || {});
  emit('lead', { id: lead.id, action: 'updated', lead });
  res.json({ lead });
});

r.delete('/leads/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM leads WHERE id=?').run(id);
  emit('lead', { id, action: 'deleted' });
  res.json({ ok: true });
});

// Audit and/or enrich a list of lead ids inside one job.
function startAuditEnrichJob(ids, { doAudit, doEnrich, title }) {
  return startJob(doEnrich ? 'enrich' : 'audit', title, { ids, audit: doAudit, enrich: doEnrich }, async (ctx) => {
    const { auditLead } = doAudit ? await audit() : {};
    const { enrichLead } = doEnrich ? await enrich() : {};
    ctx.setTotal(ids.length);
    let audited = 0;
    let enriched = 0;
    await pool(ids, 3, async (id) => {
      const lead = getLead(id);
      if (!lead) return ctx.tick();
      try {
        if (doAudit && lead.website) {
          await auditLead(id, { signal: ctx.signal });
          audited++;
          ctx.log(`Audited ${lead.name}`);
        }
        if (doEnrich) {
          const out = await enrichLead(id, { log: (m) => ctx.log(`${lead.name}: ${m}`), signal: ctx.signal });
          enriched++;
          if (out?.filled?.length) ctx.log(`${lead.name}: found ${out.filled.join(', ')}`);
        }
      } catch (e) {
        ctx.log(`${lead.name}: ${e.message}`, 'warn');
      }
      ctx.tick();
    }, ctx.signal);
    emit('leads', { action: 'bulk', count: ids.length });
    return { audited, enriched };
  });
}

// Check the contacts of many leads: proven values stay, the rest leave the lead.
function startVerifyJob(ids, { claude }) {
  return startJob('enrich', `Check the contacts of ${ids.length} leads${claude ? ' with Claude' : ''}`, { ids, claude }, async (ctx) => {
    const { verifyAndSave } = await import('../lib/identity.js');
    ctx.setTotal(ids.length);
    const totals = { checked: 0, skipped: 0, filled: 0, removed: 0, cancelled: 0 };
    await pool(ids, 3, async (id) => {
      const lead = getLead(id);
      if (!lead) return ctx.tick();
      try {
        const out = await verifyAndSave(id, { claude, signal: ctx.signal, log: (m, level) => { if (level === 'warn') ctx.log(`${lead.name}: ${m}`, 'warn'); } });
        if (out.skipped) totals.skipped++;
        else {
          totals.checked++;
          totals.filled += out.filled.length;
          totals.removed += out.removed.length;
          totals.cancelled += out.cancelled || 0;
          const notes = [out.filled.length && `proven ${out.filled.join(', ')}`, out.removed.length && `removed ${out.removed.map((x) => x.field).join(', ')}`].filter(Boolean);
          ctx.log(`${lead.name}: ${notes.join('; ') || 'no change'}`);
        }
      } catch (e) {
        ctx.log(`${lead.name}: ${e.message}`, 'warn');
      }
      ctx.tick();
    }, ctx.signal);
    emit('leads', { action: 'bulk', count: ids.length });
    return totals;
  });
}

// Claude searches the web for each lead itself. Slower (about 2 minutes for each one). Its claims still need proof.
function startDeepJob(ids) {
  return startJob('enrich', `Deep check of ${ids.length} leads with Claude`, { ids }, async (ctx) => {
    const { deepCheckAndSave } = await import('../lib/identity.js');
    ctx.setTotal(ids.length);
    const totals = { clean: 0, has_site: 0, maybe_site: 0, not_a_client: 0, failed: 0, cost_usd: 0 };
    await pool(ids, 3, async (id) => {
      const lead = getLead(id);
      if (!lead) return ctx.tick();
      try {
        const out = await deepCheckAndSave(id, { signal: ctx.signal, log: (m, level) => {
          const cost = /cost \$([\d.]+)/.exec(m);
          if (cost) totals.cost_usd = Math.round((totals.cost_usd + Number(cost[1])) * 1000) / 1000;
          if (level === 'warn') ctx.log(`${lead.name}: ${m}`, 'warn');
        } });
        if (out.verdict in totals) totals[out.verdict]++;
        ctx.log(`${lead.name}: ${out.verdict}${out.added.length ? `; proven ${out.added.join(', ')}` : ''}`);
      } catch (e) {
        totals.failed++;
        ctx.log(`${lead.name}: ${e.message}`, 'warn');
      }
      ctx.tick();
    }, ctx.signal);
    emit('leads', { action: 'bulk', count: ids.length });
    return totals;
  });
}

r.post('/leads/bulk', (req, res) => {
  const { ids = [], action, value } = req.body || {};
  const idList = ids.map(Number).filter(Boolean);
  if (!idList.length) throw httpError(400, 'No leads selected');
  let affected = 0;
  let job = null;
  switch (action) {
    case 'status':
      if (!STATUS_KEYS.includes(value)) throw httpError(400, 'Unknown status');
      tx(() => { for (const id of idList) { applyLeadPatch(id, { status: value }); affected++; } });
      break;
    case 'tag':
    case 'untag': {
      const tag = String(value || '').trim();
      if (!tag) throw httpError(400, 'Tag is empty');
      tx(() => {
        for (const id of idList) {
          const l = getLead(id);
          if (!l) continue;
          const tags = new Set(l.tags || []);
          action === 'tag' ? tags.add(tag) : tags.delete(tag);
          updateLead(id, { tags: [...tags] });
          affected++;
        }
      });
      break;
    }
    case 'dnc':
      tx(() => { for (const id of idList) { applyLeadPatch(id, { do_not_contact: value !== false }); affected++; } });
      break;
    case 'delete':
      affected = Number(db.prepare(`DELETE FROM leads WHERE id IN (${idList.map(() => '?').join(',')})`).run(...idList).changes);
      break;
    case 'audit':
      job = startAuditEnrichJob(idList, { doAudit: true, doEnrich: false, title: `Audit ${idList.length} websites` });
      affected = idList.length;
      break;
    case 'enrich':
      job = startAuditEnrichJob(idList, { doAudit: false, doEnrich: true, title: `Find contacts for ${idList.length} leads` });
      affected = idList.length;
      break;
    case 'verify':
      job = startVerifyJob(idList, { claude: value !== 'rules' });
      affected = idList.length;
      break;
    case 'deep':
      job = startDeepJob(idList);
      affected = idList.length;
      break;
    default:
      throw httpError(400, `Unknown action "${action}"`);
  }
  emit('leads', { action: 'bulk', count: affected });
  res.json({ ok: true, affected, job_id: job?.id });
});

r.post('/leads/import', (req, res) => {
  const { leads = [], audit: doAudit = false, enrich: doEnrich = false } = req.body || {};
  let created = 0;
  let duplicates = 0;
  let suppressed = 0;
  const ids = [];
  tx(() => {
    for (const c of leads) {
      if (!c?.name?.trim()) continue;
      if (isSuppressed(c)) { suppressed++; continue; }
      const dup = findDuplicate(c);
      if (dup) {
        duplicates++;
        const { key, duplicate_of, suppressed: _s, snippet, url, extra, ...fields } = c;
        mergeLeadFields(dup, fields, c.source || 'import');
        continue;
      }
      const { key, duplicate_of, suppressed: _s, snippet, url, ...fields } = c;
      const extra = { ...(c.extra || {}) };
      if (snippet) extra.snippet = snippet;
      if (url) extra.source_url = url;
      // Social / AI results carry the search area as their city: a landline area code is more exact.
      const phoneCity = UNSURE_CITY_SOURCES.includes(c.source) ? cityFromPhone(fields.phone) : null;
      if (phoneCity && normalizeName(phoneCity) !== normalizeName(fields.city)) {
        extra.search_area = fields.city || null;
        fields.city = phoneCity;
      }
      const lead = insertLead({ source: 'manual', ...fields, extra });
      ids.push(lead.id);
      created++;
    }
  });
  let job = null;
  if (ids.length && (doAudit || doEnrich)) {
    job = startAuditEnrichJob(ids, { doAudit, doEnrich, title: `Check ${ids.length} imported leads` });
  }
  emit('leads', { action: 'imported', count: created });
  if (created) emit('toast', { level: 'success', text: `${created} leads imported${duplicates ? `, ${duplicates} already existed` : ''}` });
  res.json({ created, duplicates, suppressed, ids, job_id: job?.id });
});

// ---------------------------------------------------------------- activities

r.post('/leads/:id/activities', (req, res) => {
  const id = Number(req.params.id);
  const lead = getLead(id);
  if (!lead) throw httpError(404, 'Lead not found');
  const { type = 'note', channel = null, direction, subject = null, body = null, created_at = null, meta = null } = req.body || {};
  const dir = direction || (type === 'reply' ? 'in' : ['dm', 'email', 'call', 'meeting', 'followup'].includes(type) ? 'out' : 'internal');
  const activity = logActivity(id, { type, channel, direction: dir, subject, body, meta: { ...(meta || {}), manual: true }, created_at });
  const patch = {};
  if (dir === 'out' && ['dm', 'email', 'call', 'followup'].includes(type)) {
    patch.last_contact_at = created_at || nowIso();
    if (['new', 'qualified'].includes(lead.status)) patch.status = 'contacted';
  }
  if (type === 'reply' && dir === 'in') {
    patch.last_reply_at = created_at || nowIso();
    if (['new', 'qualified', 'contacted'].includes(lead.status)) patch.status = 'replied';
    if (getSettings().outreach.stop_on_reply) {
      db.prepare("UPDATE messages SET status='cancelled', error='Lead replied', updated_at=? WHERE lead_id=? AND status IN ('draft','queued') AND step > 0").run(nowIso(), id);
    }
  }
  const updated = Object.keys(patch).length ? applyLeadPatch(id, patch) : lead;
  emit('lead', { id, action: 'updated', lead: updated });
  res.json({ activity, lead: updated });
});

r.delete('/activities/:id', (req, res) => {
  const a = db.prepare('SELECT lead_id FROM activities WHERE id=?').get(req.params.id);
  db.prepare('DELETE FROM activities WHERE id=?').run(req.params.id);
  if (a) emit('lead', { id: a.lead_id, action: 'updated' });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- stats

const OUT_TYPES = "('email','dm','followup','call')";

r.get('/stats/overview', (req, res) => {
  const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const stageIdx = Object.fromEntries(STATUSES.map((s, i) => [s.key, i]));

  const leads = all('SELECT id, status, last_contact_at, last_reply_at, do_not_contact, deal_value, monthly_value FROM leads');
  const contactedSet = new Set();
  const repliedSet = new Set();
  const reached = new Array(7).fill(0); // new .. won
  for (const l of leads) {
    let idx = l.status === 'lost' ? 0 : stageIdx[l.status] ?? 0;
    if (l.last_contact_at) idx = Math.max(idx, stageIdx.contacted);
    if (l.last_reply_at) idx = Math.max(idx, stageIdx.replied);
    if (l.status === 'won') idx = stageIdx.won;
    if (idx >= stageIdx.contacted) contactedSet.add(l.id);
    if (idx >= stageIdx.replied) repliedSet.add(l.id);
    for (let i = 0; i <= Math.min(idx, 6); i++) reached[i]++;
  }

  const sumWhere = (col, statuses) => leads.filter((l) => statuses.includes(l.status)).reduce((a, l) => a + (Number(l[col]) || 0), 0);
  const totals = {
    leads: leads.length,
    no_website: one("SELECT COUNT(*) n FROM leads WHERE website_status IN ('none','social_only','dead')").n,
    outdated: one("SELECT COUNT(*) n FROM leads WHERE website_status IN ('outdated','weak')").n,
    contacted: contactedSet.size,
    replied: repliedSet.size,
    interested: leads.filter((l) => ['interested', 'negotiating'].includes(l.status)).length,
    won: leads.filter((l) => l.status === 'won').length,
    lost: leads.filter((l) => l.status === 'lost').length,
    dnc: leads.filter((l) => l.do_not_contact).length,
    pipeline_value: sumWhere('deal_value', ['replied', 'interested', 'negotiating']),
    won_value: sumWhere('deal_value', ['won']),
    mrr: sumWhere('monthly_value', ['won']),
    sent_total: one(`SELECT COUNT(*) n FROM activities WHERE direction='out' AND type IN ${OUT_TYPES}`).n,
    replies_total: one("SELECT COUNT(*) n FROM activities WHERE type='reply' AND direction='in'").n,
  };

  const by = (col, limit = 12) =>
    all(`SELECT COALESCE(NULLIF(${col}, ''), 'unknown') key, COUNT(*) count FROM leads GROUP BY 1 ORDER BY count DESC LIMIT ?`, limit);

  // Timeline: bucket by local (Athens) date in JS.
  const tz = getSettings().outreach.timezone || 'Europe/Athens';
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const buckets = new Map();
  for (let i = days - 1; i >= 0; i--) {
    const d = localDate(new Date(Date.now() - i * 86400000).toISOString(), tz);
    buckets.set(d, { date: d, sent: 0, replies: 0, leads: 0 });
  }
  const bump = (iso, field) => {
    const b = buckets.get(localDate(iso, tz));
    if (b) b[field]++;
  };
  for (const a of all(`SELECT created_at, type, direction FROM activities WHERE created_at >= ? AND ((direction='out' AND type IN ${OUT_TYPES}) OR (type='reply' AND direction='in'))`, since)) {
    bump(a.created_at, a.type === 'reply' ? 'replies' : 'sent');
  }
  for (const l of all('SELECT created_at FROM leads WHERE created_at >= ?', since)) bump(l.created_at, 'leads');

  // Channels: leads contacted per channel, and how many of them replied after that.
  const channels = all(
    `SELECT a.channel channel, COUNT(DISTINCT a.lead_id) sent,
            COUNT(DISTINCT CASE WHEN l.last_reply_at IS NOT NULL AND l.last_reply_at >= a.created_at THEN a.lead_id END) replies
     FROM activities a JOIN leads l ON l.id=a.lead_id
     WHERE a.direction='out' AND a.type IN ${OUT_TYPES} AND a.channel IS NOT NULL
     GROUP BY a.channel ORDER BY sent DESC`,
  ).map((c) => ({ ...c, rate: c.sent ? c.replies / c.sent : 0 }));

  const templates = all(
    `SELECT t.id, t.name, COUNT(DISTINCT m.lead_id) sent,
            COUNT(DISTINCT CASE WHEN l.last_reply_at IS NOT NULL AND l.last_reply_at >= m.sent_at THEN m.lead_id END) replies
     FROM messages m JOIN templates t ON t.id=m.template_id JOIN leads l ON l.id=m.lead_id
     WHERE m.status='sent' GROUP BY t.id ORDER BY sent DESC`,
  ).map((t) => ({ ...t, rate: t.sent ? t.replies / t.sent : 0 }));

  const recent = all(
    `SELECT a.*, l.name lead_name FROM activities a JOIN leads l ON l.id=a.lead_id
     WHERE a.type NOT IN ('created','audit','enrich') ORDER BY a.created_at DESC, a.id DESC LIMIT 15`,
  ).map((a) => ({ ...rowToActivity(a), lead_name: a.lead_name }));

  const upcoming = all(
    `SELECT id, name, status, next_action_at FROM leads
     WHERE next_action_at IS NOT NULL AND do_not_contact=0 AND status IN (${OPEN_STATUSES.map(() => '?').join(',')})
     ORDER BY next_action_at ASC LIMIT 10`,
    ...OPEN_STATUSES,
  );

  const hot = all(
    `SELECT * FROM leads WHERE do_not_contact=0 AND status IN ('new','qualified')
       AND ((email IS NOT NULL AND email<>'') OR (instagram IS NOT NULL AND instagram<>'') OR (facebook IS NOT NULL AND facebook<>'') OR (phone IS NOT NULL AND phone<>''))
     ORDER BY score DESC, id DESC LIMIT 8`,
  ).map(rowToLead);

  res.json({
    totals,
    reply_rate: totals.contacted ? totals.replied / totals.contacted : 0,
    funnel: STATUSES.slice(0, 7).map((s, i) => ({ status: s.key, count: reached[i] })),
    by_status: STATUSES.map((s) => ({ key: s.key, count: leads.filter((l) => l.status === s.key).length, value: sumWhere('deal_value', [s.key]) })),
    by_source: by('source'),
    by_website_status: by('website_status'),
    by_category: by('category', 10),
    by_city: by('city', 10),
    timeline: [...buckets.values()],
    channels,
    templates,
    recent,
    upcoming,
    hot,
  });
});

// ---------------------------------------------------------------- templates

const TEMPLATE_FIELDS = ['name', 'channel', 'language', 'kind', 'audience', 'subject', 'body', 'use_ai', 'ai_instructions'];

r.get('/templates', (req, res) => {
  res.json(db.prepare('SELECT * FROM templates ORDER BY channel, kind, id').all().map(rowToTemplate));
});

r.post('/templates', (req, res) => {
  const b = req.body || {};
  if (!b.name?.trim()) throw httpError(400, 'Template name is required');
  const vals = TEMPLATE_FIELDS.map((k) => (k === 'use_ai' ? (b.use_ai === false ? 0 : 1) : b[k] ?? null));
  const out = db.prepare(`INSERT INTO templates (${TEMPLATE_FIELDS.join(',')}) VALUES (${TEMPLATE_FIELDS.map(() => '?').join(',')})`).run(...vals);
  res.status(201).json({ template: getTemplate(Number(out.lastInsertRowid)) });
});

r.patch('/templates/:id', (req, res) => {
  const b = req.body || {};
  const keys = TEMPLATE_FIELDS.filter((k) => k in b);
  if (keys.length) {
    const vals = keys.map((k) => (k === 'use_ai' ? (b.use_ai ? 1 : 0) : b[k]));
    db.prepare(`UPDATE templates SET ${keys.map((k) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...vals, nowIso(), req.params.id);
  }
  const template = getTemplate(req.params.id);
  if (!template) throw httpError(404, 'Template not found');
  res.json({ template });
});

r.delete('/templates/:id', (req, res) => {
  db.prepare('UPDATE messages SET template_id=NULL WHERE template_id=?').run(req.params.id);
  db.prepare('DELETE FROM templates WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- settings + system

r.get('/settings', (req, res) => res.json(maskedSettings()));

r.put('/settings', (req, res) => {
  updateSettings(req.body || {});
  if (req.body?.outreach || req.body?.smtp || req.body?.imap) emitOutbox();
  res.json(maskedSettings());
});

r.post('/settings/test-smtp', async (req, res) => {
  const s = getSettings();
  if (!smtpConfigured(s)) return res.json({ ok: false, error: 'Fill in host, user and password first.' });
  try {
    await verifySmtp();
    const to = req.body?.to || s.smtp.from_email || s.smtp.user;
    await sendEmail({ to, subject: 'Agora Leads · test e-mail', text: 'This is a test e-mail from Agora Leads. Sending works.\n\nΑυτό είναι ένα δοκιμαστικό e-mail. Η αποστολή λειτουργεί.' });
    res.json({ ok: true, to });
  } catch (e) {
    res.json({ ok: false, error: String(e.response || e.message || e) });
  }
});

r.post('/settings/test-imap', async (req, res) => {
  const { imap } = getSettings();
  if (!imap.host || !imap.user || !imap.pass) return res.json({ ok: false, error: 'Fill in host, user and password first.' });
  try {
    res.json(await testImap());
  } catch (e) {
    res.json({ ok: false, error: String(e.responseText || e.message || e) });
  }
});

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
r.get('/system', (req, res) => {
  res.json({
    version: pkg.version,
    node: process.version,
    data_dir: DATA_DIR,
    counts: {
      leads: db.prepare('SELECT COUNT(*) n FROM leads').get().n,
      messages: db.prepare('SELECT COUNT(*) n FROM messages').get().n,
      activities: db.prepare('SELECT COUNT(*) n FROM activities').get().n,
    },
  });
});

// ---------------------------------------------------------------- jobs

r.get('/jobs', (req, res) => res.json(listJobs(Math.min(200, Number(req.query.limit) || 30))));
r.get('/jobs/:id', (req, res) => {
  const job = getJob(req.params.id);
  if (!job) throw httpError(404, 'Job not found');
  res.json(job);
});
r.post('/jobs/:id/cancel', (req, res) => res.json({ ok: cancelJob(req.params.id) }));

// Delete finished jobs (and their saved results). A running job must be cancelled first.
r.post('/jobs/clear', (req, res) => {
  const out = db.prepare("DELETE FROM jobs WHERE status IN ('done','error','cancelled')").run();
  emit('job', { action: 'cleared' });
  res.json({ affected: Number(out.changes) });
});

r.delete('/jobs/:id', (req, res) => {
  const job = getJob(req.params.id, { withResult: false });
  if (!job) throw httpError(404, 'Job not found');
  if (['running', 'queued'].includes(job.status)) throw httpError(409, 'This job is still running. Cancel it first.');
  db.prepare('DELETE FROM jobs WHERE id=?').run(job.id);
  emit('job', { id: job.id, action: 'deleted' });
  res.json({ ok: true });
});

// Remove rows from a finder job's saved results (wrong results the user does not want to see again).
r.post('/jobs/:id/remove-results', (req, res) => {
  const job = getJob(req.params.id);
  if (!job) throw httpError(404, 'Job not found');
  const keys = new Set((req.body?.keys || []).map(String));
  const list = Array.isArray(job.result?.results) ? job.result.results : [];
  const results = list.filter((c) => !keys.has(String(c.key)));
  const result = { ...(job.result || {}), results };
  db.prepare('UPDATE jobs SET result_json=? WHERE id=?').run(JSON.stringify(result), job.id);
  res.json({ ok: true, removed: list.length - results.length, remaining: results.length });
});

export default r;
