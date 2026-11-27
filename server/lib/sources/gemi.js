// ΓΕΜΗ (General Commercial Registry) open data: newly founded businesses by region and activity (ΚΑΔ).
// API: https://opendata-api.businessportal.gr/api/opendata/v1 (free key from https://opendata.businessportal.gr/register).
// The registry has the e-mail and the phone of most new companies, and the founding date of all of them.
// The API allows 8 requests per minute. The e-mail in the registry is often the accountant's, who made the
// registration: it is used only when it matches the name of the company or of its owner.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, normalizeUrl } from '../../db.js';
import { getSettings } from '../../settings.js';
import { fetchJson, sleep } from '../http.js';
import { CATEGORY_KAD } from '../../../shared/constants.js';
import { looseLatin, websiteStatusOf } from './common.js';
import { formatPhone } from '../enrich.js';

const BASE = 'https://opendata-api.businessportal.gr/api/opendata/v1';
export const GEMI_NO_KEY =
  'ΓΕΜΗ needs a free API key. Register at https://opendata.businessportal.gr/register, then paste the key in Settings → ΓΕΜΗ.';

const key = () => getSettings().gemi?.api_key || '';
const digits = (s) => String(s || '').replace(/\D/g, '');

// 8 requests per minute (the API says so in its ratelimit headers): one request every 7.6 s, for all searches together.
const GAP_MS = 7600;
let turns = Promise.resolve();
let nextAt = 0;
function waitTurn(signal) {
  const turn = turns.then(async () => {
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait, signal);
    nextAt = Date.now() + GAP_MS;
  });
  turns = turn.catch(() => {});
  return turn;
}

async function gemiGet(p, params = {}, { signal } = {}) {
  if (!key()) throw new Error(GEMI_NO_KEY);
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : String(v)]));
  const url = `${BASE}${p}${qs.size ? `?${qs}` : ''}`;
  for (let attempt = 0; ; attempt++) {
    await waitTurn(signal);
    try {
      return await fetchJson(url, { headers: { api_key: key() }, timeout: 45000, signal });
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw new Error(`ΓΕΜΗ refused the API key (HTTP ${e.status}). Check it in Settings → ΓΕΜΗ.`);
      if ((e.status === 429 || e.status === 503) && attempt < 3) {
        nextAt = Date.now() + 20000 * (attempt + 1); // the minute is used up: wait for a new one
        continue;
      }
      throw e;
    }
  }
}

// Metadata lists change rarely: cached in the data folder for 7 days.
async function meta(kind, { signal } = {}) {
  const file = path.join(DATA_DIR, `gemi-${kind}.json`);
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - c.at < 7 * 86400000 && Array.isArray(c.items) && c.items.length) return c.items;
  } catch { /* no cache yet */ }
  const items = await gemiGet(`/metadata/${kind}`, {}, { signal });
  fs.writeFileSync(file, JSON.stringify({ at: Date.now(), items }));
  return items;
}

// Activity ids whose ΚΑΔ code starts with one of the category prefixes.
export function activityIdsFor(categories, activities) {
  const prefixes = [...new Set(categories.flatMap((c) => CATEGORY_KAD[c] || []))].map(digits).filter(Boolean);
  if (!prefixes.length) return [];
  return activities.filter((a) => prefixes.some((p) => digits(a.id).startsWith(p))).map((a) => a.id);
}

// The main activity codes of a company: type "Κύρια" and still valid (an old ΚΑΔ 2008 code has an end date).
function mainCodes(company) {
  const now = (company.activities || []).filter((a) => a.activity?.id && !a.dtTo);
  const main = now.filter((a) => /κύρια|main/i.test(a.type || ''));
  return (main.length ? main : now.slice(0, 1)).map((a) => String(a.activity.id));
}

// The category of a company from its main activity code.
function categoryOf(company, wanted) {
  const codes = mainCodes(company).map(digits);
  for (const c of wanted) if ((CATEGORY_KAD[c] || []).map(digits).some((p) => codes.some((code) => code.startsWith(p)))) return c;
  return wanted[0] || null;
}

// "Θεσσαλονίκη" -> municipality / prefecture ids ("ΘΕΣΣΑΛΟΝΙΚΗΣ", "ΑΘΗΝΑΙΩΝ" are genitive: compare word stems).
async function areaIds(area, { signal }) {
  const raw = looseLatin(String(area || '').split(',')[0]).replace(/\s+/g, ' ').trim();
  if (!raw) return {};
  const stem = raw.slice(0, Math.max(4, Math.min(6, raw.length - 2)));
  const match = (descr) => looseLatin(String(descr || '').replace(/δήμος|δημος|νομός|νομος|περιφερειακή ενότητα/gi, ' ')).split(' ').some((w) => w.startsWith(stem)) ||
    looseLatin(descr).replace(/\s+/g, ' ').includes(raw);
  const municipalities = (await meta('municipalities', { signal })).filter((m) => match(m.descr) || match(m.descrEn));
  if (municipalities.length) return { municipalities: municipalities.map((m) => m.id), label: municipalities.map((m) => m.descr).join(', ') };
  const prefectures = (await meta('prefectures', { signal })).filter((p) => match(p.descr) || match(p.descrEn));
  if (prefectures.length) return { prefectures: prefectures.map((p) => p.id), label: prefectures.map((p) => p.descr).join(', ') };
  return { notFound: true };
}

const goodUrl = (u) => {
  const s = String(u || '').trim();
  if (!s || /^(-+|n\/?a|www\.?|http:\/\/|https:\/\/)$/i.test(s) || /@/.test(s) || !/\.[a-z]{2,}/i.test(s)) return null;
  return normalizeUrl(s) || null;
};
const goodEmail = (e) => (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(e || '').trim()) ? String(e).trim().toLowerCase() : null);
// Does the registry e-mail belong to the company? It must contain a word of its name, title or owner's name.
// Otherwise it is usually the accountant's office, which registered the company (and many others).
const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|protonmail|proton|yandex|mail|gmx|zoho|otenet|hol|forthnet|freemail|windowslive|cytanet|vodafone|in)\./i;
const ACCOUNTANT = /logist|accoun|forolog|taxis|tax-|consult|audit|elegk|misthod|grafeio|symvoul|simvoul|lawoffice|dikigor/i;
const NOT_A_NAME = new Set(['monoprosopi', 'etairia', 'etaireia', 'idiotiki', 'kefalaiouxiki', 'kefaleouxiki', 'omorithmi', 'eterorithmi', 'anonimi', 'company', 'group', 'hellas', 'ellas', 'greece', 'ellada', 'services', 'ipiresies', 'emporiki', 'texniki', 'kentro', 'center', 'centre', 'studio', 'store', 'shop']);
// Words that identify the company: its titles, its name, and the surname of each person (a person's name is written
// "SURNAME FIRST-NAME FATHER'S-NAME"). First names are left out: an accountant called Χρήστος would match every Χρήστος.
const words = (t) => looseLatin(t || '').split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !NOT_A_NAME.has(w));
const surname = (t) => words(t).slice(0, 1);
function nameWords(co) {
  const sole = /ΑΤΟΜΙΚΗ/i.test(co.legalType?.descr || '');
  const list = [
    ...[...(co.coTitlesEl || []), ...(co.coTitlesEn || [])].flatMap(words),
    ...(sole ? surname(co.coNameEl) : words(co.coNameEl)),
    ...(sole ? [] : (co.coNamesEn || []).flatMap(words)),
    ...(co.persons || []).flatMap((x) => surname(x.personName)),
  ];
  return [...new Set(list)];
}
export function registryEmailCheck(email, co, sharedCount = 1) {
  const e = goodEmail(email);
  if (!e) return { ok: false, why: 'none' };
  if (sharedCount > 1) return { ok: false, why: `the same e-mail is on ${sharedCount} companies (an accountant's)` };
  const [local, domain] = e.split('@');
  const label = FREE_MAIL.test(domain) ? '' : domain.replace(/\.[a-z]{2,}$/i, '').replace(/^www\./, '');
  const hay = looseLatin(`${local} ${label}`).replace(/[^a-z0-9]/g, '');
  if (ACCOUNTANT.test(e)) return { ok: false, why: 'an accountant or office e-mail' };
  const hit = nameWords(co).find((w) => hay.includes(w.slice(0, Math.min(w.length, 5))));
  if (hit) return { ok: true, why: `matches "${hit}"` };
  return { ok: false, why: 'does not match the name of the company or the owner' };
}
const owners = (co) => (co.persons || []).filter((x) => x.personName && !x.dtTo && /διαχειρ|εκπρόσωπ|μοναδικ|ομόρρυθμ|πρόεδρ|ιδιοκτ/i.test(`${x.role} ${x.category}`)).map((x) => x.personName.trim());

const LEGAL_SUFFIX = /\s*(ι\.?\s?κ\.?\s?ε\.?|ο\.?\s?ε\.?|ε\.?\s?ε\.?|α\.?\s?ε\.?|μονοπρόσωπη|ike|i\.?k\.?e\.?|o\.?e\.?|e\.?e\.?|s\.?a\.?)\s*$/i;

function toCandidate(co, wanted, shared = {}) {
  const title = [...(co.coTitlesEl || []), ...(co.coTitlesEn || [])].find((t) => t && t.trim());
  const name = String(title || co.coNameEl || (co.coNamesEn || [])[0] || '').replace(LEGAL_SUFFIX, '').trim();
  const c = {
    key: `gemi:${co.arGemi}`,
    name,
    category: categoryOf(co, wanted),
    city: co.city || co.municipality?.descr || co.prefecture?.descr || null,
    address: [co.street, co.streetNumber].filter(Boolean).join(' ') || null,
    postcode: co.zipCode || null,
    email: null,
    phone: null,
    website: goodUrl(co.url),
    source: 'gemi',
    source_ref: `gemi/${co.arGemi}`,
    url: `https://publicity.businessportal.gr/company/${co.arGemi}`,
    snippet: [co.legalType?.descr, (co.activities || [])[0]?.activity?.descr].filter(Boolean).join(' · '),
    extra: {
      gemi: co.arGemi,
      afm: co.afm || null,
      legal_name: co.coNameEl || null,
      founded: co.incorporationDate || null,
      legal_type: co.legalType?.descr || null,
      kad: (co.activities || []).map((a) => a.activity?.descr).filter(Boolean).slice(0, 3),
      owners: owners(co).slice(0, 3),
    },
  };
  // Contacts from the registry: only when they belong to the company itself (see registryEmailCheck).
  const em = registryEmailCheck(co.email, co, shared.email?.get(String(co.email || '').trim().toLowerCase()) || 1);
  const phone = formatPhone(co.phone);
  const phoneShared = (shared.phone?.get(phone) || 1) > 1;
  if (em.ok) c.email = goodEmail(co.email);
  if (phone && !phoneShared && (em.ok || phone.startsWith('69'))) c.phone = phone;
  c.extra.registry_contact = { email: goodEmail(co.email), email_check: em.why, phone: phone || null, phone_shared: phoneShared || undefined };
  c.website_status = websiteStatusOf(c);
  return c;
}

// { area, categories, days, limit } -> Candidate[] (newest first)
export async function searchGemi({ area = '', categories = [], days = 90, limit = 100 }, { signal, log } = {}) {
  if (!key()) throw new Error(GEMI_NO_KEY);
  const cutoff = Date.now() - Math.max(7, Number(days) || 90) * 86400000;
  log?.('ΓΕΜΗ: loading activity codes and areas…');
  const activities = await meta('activities', { signal });
  const ids = activityIdsFor(categories, activities);
  if (!ids.length) throw new Error('No ΚΑΔ codes for these categories. Pick a category such as restaurant, hotel, café, beauty or clothes.');
  const where = await areaIds(area, { signal });
  if (where.notFound) throw new Error(`ΓΕΜΗ has no municipality or prefecture called "${area}". Try the city name, e.g. Θεσσαλονίκη, Αθήνα, Πάτρα.`);
  log?.(`ΓΕΜΗ: ${ids.length} activity codes${where.label ? ` · area: ${where.label.slice(0, 120)}` : ' · all Greece'} · founded in the last ${days} days`);

  const out = new Map();
  const raws = new Map();
  const shared = { email: new Map(), phone: new Map() };
  // Few codes: ask for them, in groups of 40 (many codes in one URL are refused).
  // Many codes (one group per request at 8 requests a minute is slow): ask for every new company of the area,
  // newest first, and keep the ones with a wanted code here. One page of 200 covers days of new companies.
  const idSet = new Set(ids.map(String));
  const byArea = ids.length > 80;
  const groups = byArea ? [null] : Array.from({ length: Math.ceil(ids.length / 40) }, (_, i) => ids.slice(i * 40, i * 40 + 40));
  const maxOffset = byArea ? 12000 : 2000;
  if (byArea) log?.('ΓΕΜΗ: many activity codes, so all new companies of the area are read and filtered here');
  let pages = 0;
  for (const group of groups) {
    if (raws.size >= limit * 3) break;
    for (let offset = 0; offset < maxOffset && raws.size < limit * 3; offset += 200) {
      if (signal?.aborted) return [...raws.values()].map((co) => toCandidate(co, categories, shared));
      let r;
      try {
        r = await gemiGet('/companies', {
          activities: group || undefined, municipalities: where.municipalities, prefectures: where.prefectures,
          isActive: true, resultsSortBy: '-incorporationDate', resultsSize: 200, resultsOffset: offset,
        }, { signal });
      } catch (e) {
        if (e.status === 404) break; // the API answers 404 when nothing matches
        throw e;
      }
      pages++;
      const list = r?.searchResults || [];
      // An e-mail or phone on several companies is an accountant's (counted over all pages of this search).
      for (const co of list) {
        const e = String(co.email || '').trim().toLowerCase();
        if (e) shared.email.set(e, (shared.email.get(e) || 0) + 1);
        const ph = formatPhone(co.phone);
        if (ph) shared.phone.set(ph, (shared.phone.get(ph) || 0) + 1);
      }
      let older = false;
      for (const co of list) {
        const t = Date.parse(co.incorporationDate);
        if (!Number.isFinite(t) || t > Date.now() + 2 * 86400000) continue; // 9999-01-01 = no real date
        if (t < cutoff) { older = true; continue; }
        if (co.isBranch) continue;
        if (byArea && !mainCodes(co).some((id) => idSet.has(id))) continue; // the main activity, not a side one
        raws.set(co.arGemi, co);
      }
      log?.(`ΓΕΜΗ: page ${pages}, ${raws.size} matching new businesses so far (8 requests a minute)`);
      if (older || list.length < 200) break;
    }
  }
  for (const [id, co] of raws) out.set(id, toCandidate(co, categories, shared));
  const withEmail = [...out.values()].filter((c) => c.email).length;
  log?.(`ΓΕΜΗ: ${out.size} new businesses, ${withEmail} with an e-mail of their own (the others are an accountant's or do not match the name)`);
  return [...out.values()].sort((a, b) => Date.parse(b.extra.founded || 0) - Date.parse(a.extra.founded || 0));
}

export async function gemiTest() {
  const r = await gemiGet('/companies', { resultsSize: 1, resultsSortBy: '-incorporationDate' });
  return { ok: true, total: r?.searchMetadata?.totalCount ?? null, newest: r?.searchResults?.[0]?.incorporationDate || null };
}
