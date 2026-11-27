// SQLite storage (built-in node:sqlite, no native build needed).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeScore } from './lib/score.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.AGORA_DATA_DIR || path.join(ROOT_DIR, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'agora.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT, city TEXT, area TEXT, address TEXT, postcode TEXT,
  lat REAL, lon REAL,
  phone TEXT, email TEXT, website TEXT,
  instagram TEXT, facebook TEXT, tiktok TEXT, whatsapp TEXT,
  google_maps_url TEXT, rating REAL, reviews INTEGER, followers INTEGER,
  website_status TEXT DEFAULT 'unknown',
  score INTEGER DEFAULT 0,
  audit_json TEXT, extra_json TEXT,
  source TEXT DEFAULT 'manual', source_ref TEXT,
  status TEXT DEFAULT 'new',
  contact_person TEXT, notes TEXT, tags_json TEXT DEFAULT '[]',
  deal_value REAL, monthly_value REAL,
  language TEXT DEFAULT 'el',
  next_action_at TEXT, last_contact_at TEXT, last_reply_at TEXT,
  do_not_contact INTEGER DEFAULT 0,
  name_key TEXT, phone_key TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS ix_leads_source_ref ON leads(source, source_ref);
CREATE INDEX IF NOT EXISTS ix_leads_name_key ON leads(name_key);
CREATE INDEX IF NOT EXISTS ix_leads_phone_key ON leads(phone_key);
CREATE INDEX IF NOT EXISTS ix_leads_email ON leads(email);
CREATE INDEX IF NOT EXISTS ix_leads_instagram ON leads(instagram);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  channel TEXT,
  direction TEXT DEFAULT 'internal',
  subject TEXT, body TEXT, meta_json TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_act_lead ON activities(lead_id, created_at);
CREATE INDEX IF NOT EXISTS ix_act_type ON activities(type, created_at);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'email',
  to_addr TEXT, subject TEXT, body TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  step INTEGER DEFAULT 0,
  template_id INTEGER,
  provider TEXT,
  auto INTEGER DEFAULT 0,
  scheduled_at TEXT, sent_at TEXT, error TEXT, message_id TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_msg_status ON messages(status, scheduled_at);
CREATE INDEX IF NOT EXISTS ix_msg_lead ON messages(lead_id);
CREATE INDEX IF NOT EXISTS ix_msg_mid ON messages(message_id);

CREATE TABLE IF NOT EXISTS templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  channel TEXT DEFAULT 'email',
  language TEXT DEFAULT 'el',
  kind TEXT DEFAULT 'first',
  audience TEXT DEFAULT 'any',
  subject TEXT, body TEXT,
  use_ai INTEGER DEFAULT 1,
  ai_instructions TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL, title TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  progress INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
  log_json TEXT DEFAULT '[]', params_json TEXT, result_json TEXT, error TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS suppression (
  value TEXT PRIMARY KEY,
  reason TEXT,
  created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`);

// Jobs that were running when the server stopped can never finish.
db.exec(`UPDATE jobs SET status='error', error='Server restarted', finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE status IN ('queued','running')`);
db.exec(`UPDATE messages SET status='queued' WHERE status='sending'`);

export const nowIso = () => new Date().toISOString();

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const parse = (s, fallback) => {
  if (s == null || s === '') return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
};

// ---------- normalisation + dedupe ----------

const GREEK_ACCENTS = { ά: 'α', έ: 'ε', ή: 'η', ί: 'ι', ϊ: 'ι', ΐ: 'ι', ό: 'ο', ύ: 'υ', ϋ: 'υ', ΰ: 'υ', ώ: 'ω', ς: 'σ' };
const NAME_STOPWORDS = /\b(ο|η|το|οι|τα|του|της|των|the|and|και|cafe|café|καφε|ike|oe|ee|ae|επε|ικε|οε|εε|αε|mon|ike)\b/g;

export function normalizeName(name) {
  if (!name) return '';
  // NFKC first: Instagram names in "fancy fonts" (𝘼𝙣𝙞𝙢𝙪𝙨) become plain letters.
  let s = String(name).normalize('NFKC').toLowerCase().normalize('NFC');
  s = s.replace(/[άέήίϊΐόύϋΰώς]/g, (c) => GREEK_ACCENTS[c] || c);
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').replace(NAME_STOPWORDS, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

// Greek numbers: returns the last 10 digits (e.g. 2310123456 / 6912345678) or '' if not a phone.
export function normalizePhone(phone) {
  if (!phone) return '';
  let d = String(phone).split(/[;,/]/)[0].replace(/\D/g, '');
  if (d.startsWith('0030')) d = d.slice(4);
  else if (d.startsWith('30') && d.length === 12) d = d.slice(2);
  return d.length >= 10 ? d.slice(-10) : '';
}

export function normalizeHandle(v) {
  if (!v) return '';
  let s = String(v).trim();
  const m = s.match(/(?:instagram\.com|tiktok\.com)\/@?([A-Za-z0-9._]+)/i);
  if (m) s = m[1];
  return s.replace(/^@/, '').replace(/\/$/, '').toLowerCase();
}

export function normalizeUrl(u) {
  if (!u) return '';
  let s = String(u).trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try {
    const url = new URL(s);
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

export const hostOf = (u) => {
  try { return new URL(normalizeUrl(u)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
};

// Find an existing lead that is the same business. Returns the id or null.
export function findDuplicate(c) {
  if (c.source && c.source_ref) {
    const r = db.prepare('SELECT id FROM leads WHERE source=? AND source_ref=?').get(c.source, c.source_ref);
    if (r) return r.id;
  }
  const ig = normalizeHandle(c.instagram);
  if (ig) {
    const r = db.prepare('SELECT id FROM leads WHERE instagram=?').get(ig);
    if (r) return r.id;
  }
  const tt = normalizeHandle(c.tiktok);
  if (tt) {
    const r = db.prepare('SELECT id FROM leads WHERE tiktok=?').get(tt);
    if (r) return r.id;
  }
  const email = (c.email || '').trim().toLowerCase();
  if (email) {
    const r = db.prepare('SELECT id FROM leads WHERE lower(email)=?').get(email);
    if (r) return r.id;
  }
  const pk = normalizePhone(c.phone);
  if (pk) {
    const r = db.prepare('SELECT id FROM leads WHERE phone_key=?').get(pk);
    if (r) return r.id;
  }
  const host = hostOf(c.website);
  if (host && !/(facebook|instagram|tiktok|google|linktr)\./.test(host)) {
    const r = db.prepare("SELECT id FROM leads WHERE website LIKE ?").get(`%${host}%`);
    if (r) return r.id;
  }
  const nk = normalizeName(c.name);
  if (nk && nk.length >= 3) {
    const rows = db.prepare('SELECT id, city, lat, lon FROM leads WHERE name_key=?').all(nk);
    for (const r of rows) {
      if (c.lat != null && r.lat != null) {
        const dKm = Math.hypot((c.lat - r.lat) * 111, (c.lon - r.lon) * 85);
        if (dKm < 0.3) return r.id;
      } else if (!c.city || !r.city || normalizeName(c.city) === normalizeName(r.city)) {
        return r.id;
      }
    }
  }
  return null;
}

export function isSuppressed(c) {
  const vals = [
    (c.email || '').toLowerCase(),
    normalizeHandle(c.instagram) && 'ig:' + normalizeHandle(c.instagram),
    normalizePhone(c.phone) && 'tel:' + normalizePhone(c.phone),
    hostOf(c.email ? c.email.split('@')[1] : '') && 'domain:' + hostOf(c.email.split('@')[1]),
  ].filter(Boolean);
  if (!vals.length) return false;
  const q = db.prepare(`SELECT 1 FROM suppression WHERE value IN (${vals.map(() => '?').join(',')}) LIMIT 1`);
  return !!q.get(...vals);
}

export function suppressLead(lead, reason = 'do not contact') {
  const ins = db.prepare('INSERT OR IGNORE INTO suppression(value, reason) VALUES (?, ?)');
  if (lead.email) ins.run(lead.email.toLowerCase(), reason);
  if (lead.instagram) ins.run('ig:' + lead.instagram, reason);
  const pk = normalizePhone(lead.phone);
  if (pk) ins.run('tel:' + pk, reason);
}

// ---------- leads ----------

const LEAD_COLUMNS = [
  'name', 'category', 'city', 'area', 'address', 'postcode', 'lat', 'lon', 'phone', 'email', 'website',
  'instagram', 'facebook', 'tiktok', 'whatsapp', 'google_maps_url', 'rating', 'reviews', 'followers',
  'website_status', 'score', 'source', 'source_ref', 'status', 'contact_person', 'notes', 'deal_value',
  'monthly_value', 'language', 'next_action_at', 'last_contact_at', 'last_reply_at', 'do_not_contact',
];

export function rowToLead(r) {
  if (!r) return null;
  const { audit_json, extra_json, tags_json, name_key, phone_key, ...rest } = r;
  return {
    ...rest,
    do_not_contact: !!r.do_not_contact,
    audit: parse(audit_json, null),
    extra: parse(extra_json, {}),
    tags: parse(tags_json, []),
  };
}

// Clean an incoming partial lead (from the API, a finder, a CSV row).
export function cleanLeadInput(c) {
  const out = {};
  for (const k of LEAD_COLUMNS) if (c[k] !== undefined) out[k] = c[k];
  for (const k of Object.keys(out)) if (typeof out[k] === 'string') out[k] = out[k].trim();
  if (out.instagram !== undefined) out.instagram = normalizeHandle(out.instagram) || null;
  if (out.tiktok !== undefined) out.tiktok = normalizeHandle(out.tiktok) || null;
  if (out.email !== undefined) out.email = out.email ? String(out.email).toLowerCase().replace(/^mailto:/, '') : null;
  if (out.website !== undefined) out.website = out.website ? normalizeUrl(out.website) || out.website : null;
  if (out.whatsapp !== undefined && out.whatsapp) {
    const pk = normalizePhone(out.whatsapp);
    out.whatsapp = pk ? '30' + pk : out.whatsapp;
  }
  if (out.do_not_contact !== undefined) out.do_not_contact = out.do_not_contact ? 1 : 0;
  for (const k of ['lat', 'lon', 'rating', 'deal_value', 'monthly_value']) {
    if (out[k] === '' ) out[k] = null;
    if (out[k] != null) out[k] = Number(out[k]);
  }
  for (const k of ['reviews', 'followers', 'score']) {
    if (out[k] === '') out[k] = null;
    if (out[k] != null) out[k] = Math.round(Number(out[k])) || 0;
  }
  return out;
}

export function getLead(id) {
  return rowToLead(db.prepare('SELECT * FROM leads WHERE id=?').get(id));
}

export function insertLead(input) {
  const c = cleanLeadInput(input);
  if (!c.name) throw new Error('A lead needs a name');
  if (!c.website_status) c.website_status = c.website ? 'unknown' : 'none';
  if (c.website_status === 'none' && (c.instagram || c.facebook || c.tiktok)) c.website_status = 'social_only';
  const tags = input.tags || [];
  const extra = input.extra || {};
  const audit = input.audit || null;
  c.score = c.score ?? computeScore({ ...c, audit, extra });
  c.name_key = normalizeName(c.name);
  c.phone_key = normalizePhone(c.phone) || null;
  c.tags_json = JSON.stringify(tags);
  c.extra_json = JSON.stringify(extra);
  c.audit_json = audit ? JSON.stringify(audit) : null;
  const keys = Object.keys(c);
  const r = db
    .prepare(`INSERT INTO leads (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
    .run(...keys.map((k) => c[k] ?? null));
  const id = Number(r.lastInsertRowid);
  logActivity(id, { type: 'created', body: `Added from ${c.source || 'manual'}` });
  return getLead(id);
}

// Update columns. `patch` may contain tags (array), extra (object, replaced), audit (object).
export function updateLead(id, patch) {
  const c = cleanLeadInput(patch);
  if (patch.tags !== undefined) c.tags_json = JSON.stringify(patch.tags || []);
  if (patch.extra !== undefined) c.extra_json = JSON.stringify(patch.extra || {});
  if (patch.audit !== undefined) c.audit_json = patch.audit ? JSON.stringify(patch.audit) : null;
  if (c.name !== undefined) c.name_key = normalizeName(c.name);
  if (c.phone !== undefined) c.phone_key = normalizePhone(c.phone) || null;
  const keys = Object.keys(c);
  if (!keys.length) return getLead(id);
  c.updated_at = nowIso();
  keys.push('updated_at');
  db.prepare(`UPDATE leads SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`).run(...keys.map((k) => c[k] ?? null), id);
  return getLead(id);
}

const FOUND_FIELDS = ['email', 'phone', 'website', 'instagram', 'facebook', 'tiktok', 'whatsapp', 'address', 'contact_person', 'google_maps_url'];

// Fill only empty fields (used by enrichers). `found` items are recorded in extra.found.
// Returns { lead, filled: [field...] }.
// Contact fields from these sources need proof (identity.js). Without `proven` they stay suggestions and are not written.
const GATED_FIELDS = new Set(['website', 'email', 'phone', 'whatsapp', 'instagram', 'facebook', 'tiktok']);
const UNPROVEN_SOURCES = new Set(['search', 'website', 'ai', 'enrich']);

export function mergeLeadFields(id, fields, source = 'enrich', { proven = false } = {}) {
  const lead = getLead(id);
  if (!lead) throw new Error('Lead not found');
  const patch = {};
  const filled = [];
  const clean = cleanLeadInput(fields);
  for (const [k, v] of Object.entries(clean)) {
    if (v == null || v === '') continue;
    if (GATED_FIELDS.has(k) && UNPROVEN_SOURCES.has(source) && !proven) continue;
    if (lead[k] == null || lead[k] === '' || (k === 'website_status' && lead[k] === 'unknown')) {
      patch[k] = v;
      filled.push(k);
    }
  }
  const extra = { ...(lead.extra || {}) };
  extra.found = [...(extra.found || [])];
  for (const [k, v] of Object.entries(clean)) {
    if (v == null || v === '' || !FOUND_FIELDS.includes(k)) continue;
    if (!extra.found.some((f) => f.field === k && String(f.value) === String(v))) {
      const unproven = GATED_FIELDS.has(k) && UNPROVEN_SOURCES.has(source) && !proven;
      extra.found.push({ field: k, value: v, source: unproven ? 'unverified' : source, ...(unproven ? { unverified: true, why: 'Not checked yet' } : {}), at: nowIso() });
    }
  }
  patch.extra = extra;
  const updated = updateLead(id, patch);
  return { lead: refreshScore(updated.id), filled };
}

// Recompute every score (after the scoring rules change). Cheap: one pass at start-up.
export function rescoreAll() {
  const rows = db.prepare('SELECT id FROM leads').all();
  tx(() => { for (const r of rows) refreshScore(r.id); });
  return rows.length;
}

export function refreshScore(id) {
  const lead = getLead(id);
  if (!lead) return null;
  let ws = lead.website_status;
  if ((ws === 'none' || !ws) && (lead.instagram || lead.facebook || lead.tiktok) && !lead.website) ws = 'social_only';
  const score = computeScore({ ...lead, website_status: ws });
  if (score !== lead.score || ws !== lead.website_status) {
    db.prepare('UPDATE leads SET score=?, website_status=? WHERE id=?').run(score, ws, id);
    return getLead(id);
  }
  return lead;
}

// ---------- activities ----------

export function logActivity(leadId, { type, channel = null, direction = 'internal', subject = null, body = null, meta = null, created_at = null }) {
  const r = db
    .prepare('INSERT INTO activities (lead_id, type, channel, direction, subject, body, meta_json, created_at) VALUES (?,?,?,?,?,?,?,COALESCE(?, strftime(\'%Y-%m-%dT%H:%M:%fZ\',\'now\')))')
    .run(leadId, type, channel, direction, subject, body, meta ? JSON.stringify(meta) : null, created_at);
  return rowToActivity(db.prepare('SELECT * FROM activities WHERE id=?').get(Number(r.lastInsertRowid)));
}

export function rowToActivity(r) {
  if (!r) return null;
  const { meta_json, ...rest } = r;
  return { ...rest, meta: parse(meta_json, null) };
}

// ---------- messages ----------

export function rowToMessage(r) {
  if (!r) return null;
  return { ...r, auto: !!r.auto };
}

export function getMessage(id) {
  return rowToMessage(db.prepare('SELECT * FROM messages WHERE id=?').get(id));
}

export function insertMessage(m) {
  const fields = {
    lead_id: m.lead_id,
    channel: m.channel || 'email',
    to_addr: m.to_addr ?? null,
    subject: m.subject ?? null,
    body: m.body ?? '',
    status: m.status || 'draft',
    step: m.step ?? 0,
    template_id: m.template_id ?? null,
    provider: m.provider ?? null,
    auto: m.auto ? 1 : 0,
    scheduled_at: m.scheduled_at ?? null,
  };
  const keys = Object.keys(fields);
  const r = db.prepare(`INSERT INTO messages (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => fields[k]));
  return getMessage(Number(r.lastInsertRowid));
}

export function updateMessage(id, patch) {
  const allowed = ['channel', 'to_addr', 'subject', 'body', 'status', 'step', 'template_id', 'provider', 'auto', 'scheduled_at', 'sent_at', 'error', 'message_id'];
  const keys = Object.keys(patch).filter((k) => allowed.includes(k));
  if (!keys.length) return getMessage(id);
  const vals = keys.map((k) => (k === 'auto' ? (patch[k] ? 1 : 0) : patch[k] ?? null));
  db.prepare(`UPDATE messages SET ${keys.map((k) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...vals, nowIso(), id);
  return getMessage(id);
}

// ---------- templates ----------

export function rowToTemplate(r) {
  if (!r) return null;
  return { ...r, use_ai: !!r.use_ai };
}

export function getTemplate(id) {
  return rowToTemplate(db.prepare('SELECT * FROM templates WHERE id=?').get(id));
}

export { parse as parseJson };
