// Contact helpers: read contacts from pages. Saving contacts on a lead goes through the proof check (identity.js).
//   const { lead, found, filled } = await enrichLead(12, { ai: true, log });
import * as cheerio from 'cheerio';
import { fetchPage } from './http.js';
import { normalizePhone, hostOf } from '../db.js';
import { socialFromUrl, looseLatin, handleKey } from './sources/common.js';

// ---------- extraction ----------

const EMAIL_RE = /[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9-]{1,63})*\.[A-Za-z]{2,12}/g;
const JUNK_EMAIL = /(example\.(com|org|gr)|domain\.(com|gr)|yourdomain|youremail|email\.com$|sentry|wixpress|@2x|\.(png|jpe?g|gif|webp|svg|bmp|ico|css|js)$|noreply|no-reply|donotreply|u00|@sentry|@localhost|test@|user@|name@|info@info|@mysite|placeholder|xxx)/i;
// Greek landlines 2xxxxxxxxx, mobiles 69xxxxxxxx, optional +30 / 0030 prefix, common separators.
const PHONE_RE = /(?<![\d+])(?:(?:\+|00)30[\s.-]?)?(?:2\d(?:[\s.-]?\d){8}|69\d(?:[\s.-]?\d){7})(?!\d)/g;

export function formatPhone(raw) {
  const d = normalizePhone(raw);
  if (!/^(2\d{9}|69\d{8})$/.test(d)) return '';
  if (d.startsWith('69')) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
  if (d.startsWith('21')) return `${d.slice(0, 3)} ${d.slice(3)}`;
  return `${d.slice(0, 4)} ${d.slice(4)}`;
}

export function cleanEmail(e) {
  const v = String(e || '').trim().toLowerCase().replace(/^mailto:/, '').split('?')[0].replace(/[.,;:]+$/, '');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,12}$/.test(v) || JUNK_EMAIL.test(v) || v.length > 80) return '';
  return v;
}

// A listing can break an address with a stray space: "lexicon .kxg@gmail.com". The match then starts after the
// dot and gives a different, real-looking address (kxg@gmail.com) of someone else. Such a cut address is dropped.
const CUT_BEFORE = /[A-Za-z0-9]\s+[._]$/;

export function emailsIn(text) {
  const s = String(text || '').replace(/\s*(\[at\]|\(at\)|\{at\})\s*/gi, '@').replace(/\s*(\[dot\]|\(dot\))\s*/gi, '.');
  const out = [];
  for (const m of s.matchAll(EMAIL_RE)) {
    if (CUT_BEFORE.test(s.slice(Math.max(0, m.index - 4), m.index))) continue;
    // A phone number right before the address, with no space ("...914info@x.co.uk"): the digits are not part of it.
    const e = cleanEmail(m[0].replace(/^\d+(?=(info|sales|enquiries|enquiry|contact|hello|office|admin|mail|bookings|booking|support|accounts|reception)@)/i, ''));
    if (e) out.push(e);
  }
  return [...new Set(out)];
}

export function phonesIn(text) {
  const out = new Map();
  for (const m of String(text || '').match(PHONE_RE) || []) {
    const f = formatPhone(m);
    if (f) out.set(normalizePhone(m), f);
  }
  return [...out.values()];
}

// Contacts from one HTML page: { emails, phones, instagram, facebook, tiktok, whatsapp, viber }
export function extractContacts(html, baseUrl) {
  const $ = typeof html === 'string' ? cheerio.load(html) : html;
  const out = { emails: new Set(), phones: new Map(), instagram: new Set(), facebook: new Set(), tiktok: new Set(), whatsapp: new Set(), viber: new Set() };
  $('a[href]').each((_, a) => {
    const href = String($(a).attr('href') || '').trim();
    if (/^mailto:/i.test(href)) {
      const e = cleanEmail(decodeSafe(href));
      if (e) out.emails.add(e);
      return;
    }
    if (/^tel:/i.test(href)) {
      const f = formatPhone(href.slice(4));
      if (f) out.phones.set(normalizePhone(f), f);
      return;
    }
    const wa = href.match(/(?:wa\.me\/|whatsapp\.com\/send\?phone=|whatsapp:\/\/send\?phone=)\+?(\d{10,15})/i);
    if (wa) { out.whatsapp.add(wa[1]); return; }
    const vb = href.match(/viber:\/\/(?:chat|add|contact)\?number=(?:%2B|\+)?(\d{10,15})/i);
    if (vb) { out.viber.add(vb[1]); return; }
    let abs = href;
    try { abs = new URL(href, baseUrl).toString(); } catch { /* keep raw */ }
    const s = socialFromUrl(abs);
    if (s?.platform === 'instagram') out.instagram.add(s.handle);
    else if (s?.platform === 'tiktok') out.tiktok.add(s.handle);
    else if (s?.platform === 'facebook') out.facebook.add(s.url);
  });
  $('script, style, noscript').remove();
  const text = $('body').text() || $.root().text();
  for (const e of emailsIn(text)) out.emails.add(e);
  for (const p of phonesIn(text)) out.phones.set(normalizePhone(p), p);
  return {
    emails: [...out.emails], phones: [...out.phones.values()], instagram: [...out.instagram], facebook: [...out.facebook],
    tiktok: [...out.tiktok], whatsapp: [...out.whatsapp], viber: [...out.viber],
  };
}

function decodeSafe(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

export function mergeContacts(a, b) {
  const out = {};
  for (const k of ['emails', 'phones', 'instagram', 'facebook', 'tiktok', 'whatsapp', 'viber']) out[k] = [...new Set([...(a?.[k] || []), ...(b?.[k] || [])])];
  return out;
}

// Pick the best email: one on the site's own domain, then a common provider address, then any.
export function bestEmail(emails, website) {
  const host = hostOf(website);
  const own = emails.find((e) => host && e.endsWith('@' + host));
  return own || emails.find((e) => /^(info|contact|hello|sales|orders|shop|office)@/.test(e)) || emails[0] || null;
}

// ---------- website crawl ----------

const CONTACT_LINK = /contact|epikoinon|επικοινων|about|sxetika|σχετικ|who-we-are|poioi|ποιοι|εμεις|emeis|profile|company|εταιρ/i;

export async function crawlSite(url, { signal, log, home } = {}) {
  const page = home || (await fetchPage(url, { timeout: 15000, signal }));
  if (!page.ok || !page.html) {
    log?.(`Website did not open (${page.error || 'HTTP ' + page.status})`, 'warn');
    return { contacts: mergeContacts(), pages: 0, final_url: page.url };
  }
  const $ = cheerio.load(page.html);
  let contacts = extractContacts($, page.url);
  const baseHost = hostOf(page.url);
  const links = new Map();
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href') || '';
    const label = $(a).text().trim().slice(0, 60);
    if (!CONTACT_LINK.test(href) && !CONTACT_LINK.test(label)) return;
    try {
      const u = new URL(href, page.url);
      if (!/^https?:$/.test(u.protocol) || hostOf(u.toString()) !== baseHost) return;
      u.hash = '';
      const k = u.toString();
      if (k !== page.url && !links.has(k)) links.set(k, label);
    } catch { /* bad href */ }
  });
  // Contact pages first, then about pages; at most 3.
  const sorted = [...links.keys()].sort((a, b) => Number(/contact|epikoinon|επικοινων/i.test(decodeSafe(b))) - Number(/contact|epikoinon|επικοινων/i.test(decodeSafe(a)))).slice(0, 3);
  let pages = 1;
  for (const link of sorted) {
    if (signal?.aborted) break;
    const p = await fetchPage(link, { timeout: 12000, signal });
    if (!p.ok || !p.html) continue;
    pages++;
    contacts = mergeContacts(contacts, extractContacts(p.html, p.url));
  }
  log?.(`Website: read ${pages} page(s): ${summarize(contacts)}`);
  return { contacts, pages, final_url: page.url };
}

const summarize = (c) =>
  [c.emails.length && `${c.emails.length} email(s)`, c.phones.length && `${c.phones.length} phone(s)`, c.instagram.length && 'Instagram', c.facebook.length && 'Facebook', c.tiktok.length && 'TikTok', c.whatsapp.length && 'WhatsApp', c.viber.length && 'Viber']
    .filter(Boolean).join(', ') || 'no contacts';

// ---------- web search ----------

// Big Greek cities, Greek + English names of the same city; a result naming another city is another business.
const CITY_GROUPS = [
  ['Αθήνα', 'Athens', 'Athina'], ['Πειραιάς', 'Piraeus', 'Pireas'], ['Θεσσαλονίκη', 'Thessaloniki', 'Salonica'], ['Πάτρα', 'Patras'],
  ['Ηράκλειο', 'Heraklion', 'Iraklio'], ['Λάρισα', 'Larissa'], ['Βόλος', 'Volos'], ['Ιωάννινα', 'Ioannina'], ['Καλαμάτα', 'Kalamata'],
  ['Χανιά', 'Chania', 'Hania'], ['Ρόδος', 'Rhodes', 'Rodos'], ['Σέρρες', 'Serres'], ['Καβάλα', 'Kavala'], ['Αλεξανδρούπολη', 'Alexandroupoli'],
  ['Κατερίνη', 'Katerini'], ['Τρίκαλα', 'Trikala'], ['Λαμία', 'Lamia'], ['Κομοτηνή', 'Komotini'], ['Ξάνθη', 'Xanthi'], ['Βέροια', 'Veria', 'Veroia'],
  ['Κέρκυρα', 'Corfu', 'Kerkyra'], ['Ρέθυμνο', 'Rethymno'], ['Χαλκίδα', 'Chalkida', 'Halkida'], ['Αγρίνιο', 'Agrinio'], ['Δράμα', 'Drama'],
].map((g) => [...new Set(g.map((c) => looseLatin(c).slice(0, 5)))]);

const DOMAIN_EXTRA = new Set(['shop', 'store', 'stores', 'boutique', 'official', 'online', 'eshop', 'gr', 'greece', 'hellas', 'el', 'world', 'group',
  'athens', 'atens', 'atina', 'tesaloniki', 'skg', 'paris', 'london', 'milano', 'milan', 'roma', 'italy', 'home', 'fashion', 'beauty', 'spa', 'salon', 'studio',
  'watches', 'watch', 'jewelry', 'jewels', 'jewellery', 'bijoux', 'bakery', 'patisserie', 'cafe', 'shoes', 'bags', 'design', 'collection', 'concept', 'living', 'cosmetics',
  'candles', 'candle', 'massage', 'pastry', 'hair', 'nails', 'sweets', 'flowers', 'gifts', 'decor', 'interior', 'atelier', 'handmade', 'bake', 'deli']);
const DOMAIN_EXTRA_LOOSE = new Set([...DOMAIN_EXTRA].map((w) => looseLatin(w).replace(/[^a-z0-9]/g, '')));

// An extra word of another trade means another business: "INFINITY" (jewelry) is not infinitynails.gr.
const TRADE_OF_WORD = {
  nails: 'beauty', hair: 'beauty', spa: 'beauty', salon: 'beauty', massage: 'beauty', beauty: 'beauty', cosmetics: 'beauty',
  bakery: 'food', patisserie: 'food', pastry: 'food', sweets: 'food', bake: 'food', cafe: 'food', deli: 'food',
  candles: 'gifts', candle: 'gifts', gifts: 'gifts', decor: 'gifts', interior: 'gifts', handmade: 'gifts',
  jewelry: 'jewelry', jewels: 'jewelry', jewellery: 'jewelry', bijoux: 'jewelry', watches: 'jewelry', watch: 'jewelry',
  fashion: 'fashion', shoes: 'fashion', bags: 'fashion', boutique: 'fashion', atelier: 'fashion', flowers: 'flowers',
};
const TRADE_OF_CATEGORY = {
  hairdresser: 'beauty', beauty: 'beauty', tattoo: 'beauty', bakery: 'food', cafe: 'food', restaurant: 'food', fast_food: 'food', bar: 'food',
  deli: 'food', butcher: 'food', wine: 'food', gifts: 'gifts', furniture: 'gifts', crafts: 'gifts', jewelry: 'jewelry',
  clothes: 'fashion', shoes: 'fashion', florist: 'flowers',
};
const otherTrade = (word, category) => {
  const a = TRADE_OF_WORD[word];
  const b = TRADE_OF_CATEGORY[category];
  return !!(a && b && a !== b);
};

export function plainDomainFor(name, url, category) {
  const key = looseLatin(name).replace(/[^a-z0-9]/g, '');
  const label = looseLatin(siteLabel(url)).replace(/[^a-z0-9]/g, '');
  if (!key || !label) return false;
  if (label === key) return true;
  const rawLabel = siteLabel(url).replace(/[^a-z0-9]/gi, '').toLowerCase();
  const rawKey = handleKey(name);
  const rawRest = rawLabel.startsWith(rawKey) ? rawLabel.slice(rawKey.length) : rawLabel.endsWith(rawKey) ? rawLabel.slice(0, -rawKey.length) : null;
  if (rawRest && otherTrade(rawRest, category)) return false;
  const rest = label.startsWith(key) ? label.slice(key.length) : label.endsWith(key) ? label.slice(0, -key.length) : null;
  return rest != null && (DOMAIN_EXTRA.has(rest) || DOMAIN_EXTRA_LOOSE.has(rest));
}

const PLATFORMS = [
  ['booking', /(^|\.)booking\.com$/], ['airbnb', /(^|\.)airbnb\.[a-z.]+$/], ['getyourguide', /(^|\.)getyourguide\.[a-z.]+$/], ['viator', /(^|\.)viator\.com$/],
  ['efood', /(^|\.)e-?food\.gr$/], ['wolt', /(^|\.)wolt\.com$/], ['box', /(^|\.)box\.gr$/], ['doctoranytime', /(^|\.)doctoranytime\.gr$/],
  ['fresha', /(^|\.)fresha\.com$/], ['booksy', /(^|\.)booksy\.com$/],
  ['clickandboat', /(^|\.)clickandboat\.com$/], ['nautal', /(^|\.)nautal\.[a-z.]+$/], ['samboat', /(^|\.)samboat\.[a-z.]+$/], ['getmyboat', /(^|\.)getmyboat\.com$/],
];
export function platformOf(url) {
  const host = hostOf(url);
  return (PLATFORMS.find(([, re]) => re.test(host)) || [])[0] || null;
}

// The keys of the lead's own city (all spellings), or a key of the raw name when it is not a big city.
export function cityKeysOf(...names) {
  const keys = new Set();
  for (const n of names.filter(Boolean)) {
    const k = looseLatin(n).slice(0, 5);
    if (k.length < 3) continue;
    const g = CITY_GROUPS.find((grp) => grp.includes(k));
    (g || [k]).forEach((x) => keys.add(x));
  }
  return [...keys];
}

// The label that carries the brand: "stores.eresparis.com" -> "eresparis", "www.daphne-valente.com" -> "daphne valente".
const PUBLIC_SUFFIX = new Set(['gr', 'com', 'net', 'org', 'eu', 'info', 'biz', 'shop', 'store', 'online', 'site', 'co', 'uk', 'de', 'it', 'fr', 'cy', 'io', 'me', 'app', 'gov', 'edu']);
// Site builders and ordering platforms: the business name is the first part of the address.
export const BUILDER_HOST = /(^|\.)(s2o\.gr|wixsite\.com|webnode\.[a-z.]+|business\.site|blogspot\.com|wordpress\.com|myshopify\.com|ueniweb\.com|site123\.me|jimdofree\.com|jimdosite\.com|jimdo\.com|weebly\.com|godaddysites\.com|squarespace\.com|carrd\.co|mozellosite\.com|webflow\.io|netlify\.app|vercel\.app|pages\.dev|github\.io|e-shop\.gr|shopflix\.gr|menu\.gr|qrmenu\.gr|glorifyapp\.com|e-menu\.gr)$/i;
export function siteLabel(url) {
  const host = hostOf(url);
  if (BUILDER_HOST.test(host)) {
    const parts = host.split('.');
    const m = host.match(BUILDER_HOST);
    const sub = parts.slice(0, parts.length - m[0].replace(/^\./, '').split('.').length);
    if (sub.length) return sub[sub.length - 1].replace(/-/g, ' ');
  }
  const labels = host.split('.').filter(Boolean);
  while (labels.length > 1 && PUBLIC_SUFFIX.has(labels.at(-1))) labels.pop();
  return (labels.at(-1) || '').replace(/-/g, ' ');
}

// Find contacts for one lead. Every value must pass the proof check; `ai` adds Claude to the check.
export async function enrichLead(leadId, { ai = false, provider, log = () => {}, signal } = {}) {
  const { verifyAndSave, PROOF_LABEL } = await import('./identity.js');
  log('Searching the web and looking for proof…');
  const out = await verifyAndSave(leadId, { claude: ai, provider, signal, log });
  const fields = out.result?.fields || {};
  const found = Object.entries(fields).map(([field, v]) => ({ field, value: v.value, source: v.proof }));
  for (const [field, v] of Object.entries(fields)) log(`${field}: ${v.value} (${PROOF_LABEL[v.proof] || v.proof})`);
  for (const c of out.result?.rejected || []) log(`Rejected ${c.field} ${c.value}: ${c.why}`, 'warn');
  for (const c of out.result?.candidates || []) log(`Not proven, kept as a suggestion: ${c.field} ${c.value}`);
  for (const x of out.removed || []) log(`Removed ${x.field} ${x.value}: no proof`, 'warn');
  log(out.filled?.length ? `Filled: ${out.filled.join(', ')}` : 'No new proven contact', out.filled?.length ? 'info' : 'warn');
  return { lead: out.lead, found, filled: out.filled || [], removed: out.removed || [] };
}
