import { STATUSES, WEBSITE_STATUSES, CHANNELS, SOURCES, CATEGORY_BY_KEY } from '@shared/constants.js';

export const STATUS_BY_KEY = Object.fromEntries(STATUSES.map((s) => [s.key, s]));
export const WEBSITE_BY_KEY = Object.fromEntries(WEBSITE_STATUSES.map((s) => [s.key, s]));
export const CHANNEL_BY_KEY = Object.fromEntries(CHANNELS.map((s) => [s.key, s]));
export const SOURCE_BY_KEY = Object.fromEntries(SOURCES.map((s) => [s.key, s]));

export const statusOf = (k) => STATUS_BY_KEY[k] || { key: k, label: k || '—', color: '#64748b', hint: '' };
export const websiteOf = (k) => WEBSITE_BY_KEY[k] || WEBSITE_BY_KEY.unknown;
export const channelLabel = (k) => CHANNEL_BY_KEY[k]?.label || k || '—';
export const sourceLabel = (k) => SOURCE_BY_KEY[k]?.label || k || '—';
export const categoryLabel = (k) => (k ? CATEGORY_BY_KEY[k]?.label || k : '—');

const nf = new Intl.NumberFormat('en-US');
const eur0 = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtNum = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : nf.format(Number(n)));
export function fmtCompact(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (Math.abs(v) >= 1e4) return `${(v / 1e3).toFixed(0)}K`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return nf.format(v);
}
export const fmtEur = (n, cents = false) => (n == null || n === '' ? '—' : (cents ? eur2 : eur0).format(Number(n) || 0));
export function fmtEurCompact(n) {
  if (n == null) return '—';
  const v = Number(n) || 0;
  if (v >= 10000) return `€${fmtCompact(v)}`;
  return fmtEur(v);
}
export const fmtPct = (r, digits = 0) => (r == null || Number.isNaN(Number(r)) ? '—' : `${(Number(r) * 100).toFixed(digits)}%`);

export function toDate(v) {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(typeof v === 'string' && /^\d{4}-\d{2}-\d{2} \d/.test(v) ? v.replace(' ', 'T') + (v.endsWith('Z') ? '' : 'Z') : v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function timeAgo(v, now = Date.now()) {
  const d = toDate(v);
  if (!d) return '—';
  const s = Math.round((now - d.getTime()) / 1000);
  const future = s < 0;
  const a = Math.abs(s);
  let out;
  if (a < 45) out = future ? 'in a moment' : 'just now';
  else if (a < 3600) out = `${Math.round(a / 60)}m`;
  else if (a < 86400) out = `${Math.round(a / 3600)}h`;
  else if (a < 86400 * 30) out = `${Math.round(a / 86400)}d`;
  else if (a < 86400 * 365) out = `${Math.round(a / (86400 * 30))}mo`;
  else out = `${Math.round(a / (86400 * 365))}y`;
  if (out === 'just now' || out === 'in a moment') return out;
  return future ? `in ${out}` : `${out} ago`;
}

const dtf = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dtfShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const tf = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
export const fmtDate = (v) => {
  const d = toDate(v);
  return d ? dtf.format(d) : '—';
};
export const fmtDateShort = (v) => {
  const d = toDate(v);
  return d ? dtfShort.format(d) : '—';
};
export const fmtTime = (v) => {
  const d = toDate(v);
  return d ? tf.format(d) : '—';
};
export function fmtDateTime(v) {
  const d = toDate(v);
  if (!d) return '—';
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  return same ? `Today ${tf.format(d)}` : `${dtfShort.format(d)} ${tf.format(d)}`;
}

/** ISO -> value for <input type="date"> (local). */
export function toDateInput(v) {
  const d = toDate(v);
  if (!d) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** <input type="date"> value -> ISO at 09:00 local. */
export function fromDateInput(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 9, 0, 0).toISOString();
}

export const pluralize = (n, one, many = `${one}s`) => `${fmtNum(n)} ${Number(n) === 1 ? one : many}`;

export function wordCount(t = '') {
  const s = String(t).trim();
  return s ? s.split(/\s+/).length : 0;
}

export function initials(name = '') {
  const parts = String(name).replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
}

/** Stable hue from a string, for avatars. */
export function hashHue(s = '') {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

export const leadPlace = (l) => [l?.area, l?.city].filter(Boolean).join(', ');
