// Settings are one JSON document per top-level section in the `settings` table.
// Secret fields are masked in API output; a masked value sent back means "keep the old value".
import { db } from './db.js';
import { DEFAULT_PRICING } from '../shared/constants.js';

export const DEFAULT_SETTINGS = {
  profile: {
    my_name: '',
    my_business: '',
    my_email: '',
    my_phone: '',
    portfolio_url: '',
    portfolio_examples: 'https://luxecandlebakery.pages.dev',
    signature: '',
    default_language: 'el',
  },
  ai: {
    default_provider: 'opencode',
    research_provider: 'claude',
    classify_provider: 'opencode',
    fallback: true,
    claude: { enabled: true, path: '', model: 'sonnet' },
    gemini_cli: { enabled: true, path: '', model: '' },
    opencode: { enabled: true, path: '', model: 'riverai/deepseek-ai/DeepSeek-V4.1-Flash' },
    gemini_api: { enabled: false, api_key: '', model: 'gemini-flash-latest' },
    openai_compat: { enabled: false, label: 'OpenRouter', base_url: 'https://openrouter.ai/api/v1', api_key: '', model: '' },
    ollama: { enabled: false, url: 'http://127.0.0.1:11434', model: 'llama3.1' },
  },
  search: { studio_url: 'http://127.0.0.1:8777', brave_api_key: '', searxng_url: '' },
  google: { places_api_key: '' },
  gemi: { api_key: '' },
  smtp: { host: 'smtp.gmail.com', port: 465, secure: true, user: '', pass: '', from_name: '', from_email: '' },
  imap: { enabled: false, host: 'imap.gmail.com', port: 993, secure: true, user: '', pass: '', poll_minutes: 5 },
  outreach: {
    auto_send: false,
    require_approval: true,
    daily_limit: 20,
    min_delay_sec: 180,
    max_delay_sec: 480,
    window_start: '09:30',
    window_end: '18:30',
    days: [1, 2, 3, 4, 5],
    timezone: 'Europe/Athens',
    follow_up: true,
    follow_up_days: 4,
    max_follow_ups: 1,
    stop_on_reply: true,
    desktop_notify: true,
    auto_classify_replies: true,
    auto_apply_reply_status: false,
    unsubscribe_text: '',
    email_design: 'sitecraft',
  },
  pricing: DEFAULT_PRICING,
};

// Paths of secret fields: section.key or section.sub.key
export const SECRET_PATHS = [
  'ai.gemini_api.api_key',
  'ai.openai_compat.api_key',
  'search.brave_api_key',
  'google.places_api_key',
  'gemi.api_key',
  'smtp.pass',
  'imap.pass',
];

const MASK = '••••';
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  return out;
}

let cache = null;

export function getSettings() {
  if (cache) return cache;
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const stored = {};
  for (const r of rows) {
    try { stored[r.key] = JSON.parse(r.value); } catch { /* ignore broken row */ }
  }
  cache = deepMerge(DEFAULT_SETTINGS, stored);
  return cache;
}

const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => {
  const ks = p.split('.');
  let cur = o;
  for (const k of ks.slice(0, -1)) cur = cur[k] ??= {};
  cur[ks.at(-1)] = v;
};

export function maskedSettings() {
  const s = structuredClone(getSettings());
  const secretsSet = {};
  for (const p of SECRET_PATHS) {
    const v = getPath(s, p);
    secretsSet[p] = !!v;
    if (v) setPath(s, p, MASK + String(v).slice(-4));
  }
  return { ...s, meta: { secretsSet } };
}

// Deep-merge a partial update. Masked secrets (starting with the mask) keep the stored value.
export function updateSettings(partial) {
  const current = getSettings();
  const incoming = structuredClone(partial || {});
  delete incoming.meta;
  for (const p of SECRET_PATHS) {
    const v = getPath(incoming, p);
    if (typeof v === 'string' && v.startsWith(MASK)) setPath(incoming, p, getPath(current, p));
  }
  const next = deepMerge(current, incoming);
  const up = db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  for (const section of Object.keys(incoming)) {
    if (section in next) up.run(section, JSON.stringify(next[section]));
  }
  cache = null;
  return getSettings();
}
