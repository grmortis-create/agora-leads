// OpenStreetMap: Nominatim geocoding (1 req/s, cached) and Overpass POI search (rotating mirrors).
import { BOT_UA, fetchJson, fetchWithTimeout, sleep } from '../http.js';
import { CATEGORIES, CATEGORY_BY_KEY } from '../../../shared/constants.js';
import { applyWebsite, websiteStatusOf } from './common.js';

// ---------- geocoding ----------

const geoCache = new Map();
let lastNominatim = 0;

export async function geocode(q, { signal } = {}) {
  const query = String(q || '').trim();
  if (!query) throw Object.assign(new Error('Type a place name, e.g. "Θεσσαλονίκη" or "Καλαμαριά"'), { status: 400 });
  const key = query.toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key);
  const wait = lastNominatim + 1100 - Date.now(); // Nominatim policy: max 1 request per second
  if (wait > 0) await sleep(wait, signal);
  lastNominatim = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=gr&accept-language=el&q=${encodeURIComponent(query)}`;
  let data;
  try {
    data = await fetchJson(url, { timeout: 15000, signal, headers: { 'user-agent': BOT_UA, referer: 'http://127.0.0.1' } });
  } catch (e) {
    throw Object.assign(new Error(`Geocoding failed (${e.message}). Check the internet connection or enter lat/lon.`), { status: 502 });
  }
  const hit = data?.[0];
  if (!hit) throw Object.assign(new Error(`Place not found in Greece: "${query}". Try a city or area name.`), { status: 404 });
  const bb = (hit.boundingbox || []).map(Number); // [south, north, west, east]
  const out = {
    lat: Number(hit.lat),
    lon: Number(hit.lon),
    display_name: hit.display_name,
    bbox: bb.length === 4 ? [bb[0], bb[2], bb[1], bb[3]] : null, // [south, west, north, east]
  };
  geoCache.set(key, out);
  return out;
}

// ---------- Overpass ----------

const MIRRORS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
let lastGood = 0; // index of the mirror that answered last

const escapeRe = (s) => String(s).replace(/["\\]/g, '');

export function buildOverpassQuery(categoryKeys, { lat, lon, radiusM, timeout = 50, max = 1500 }) {
  const cats = (categoryKeys?.length ? categoryKeys : ['bakery']).map((k) => CATEGORY_BY_KEY[k]).filter(Boolean);
  if (!cats.length) throw Object.assign(new Error('Pick at least one known category'), { status: 400 });
  const area = `(around:${Math.round(radiusM)},${lat.toFixed(6)},${lon.toFixed(6)})`;
  const parts = [];
  for (const c of cats) {
    for (const [k, re] of c.osm) parts.push(`nwr["${escapeRe(k)}"~"^(${escapeRe(re)})$"]["name"]${area};`);
  }
  return `[out:json][timeout:${timeout}];(${parts.join('')});out center tags ${max};`;
}

async function overpass(query, { signal, log }) {
  const errors = [];
  for (let n = 0; n < MIRRORS.length; n++) {
    if (signal?.aborted) throw new Error('Cancelled');
    const i = (lastGood + n) % MIRRORS.length;
    const url = MIRRORS[i];
    const host = new URL(url).hostname;
    log?.(`Overpass: asking ${host}…`);
    const t0 = Date.now();
    try {
      const r = await fetchWithTimeout(url, {
        method: 'POST',
        timeout: 60000,
        signal,
        headers: { 'user-agent': BOT_UA, 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: 'data=' + encodeURIComponent(query),
      });
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}${/capacity|too many/i.test(text) ? ' (server busy)' : ''}`);
      let data;
      try { data = JSON.parse(text); } catch { throw new Error('not JSON (server busy?)'); }
      if (data.remark && /runtime error|timed out/i.test(data.remark) && !data.elements?.length) throw new Error(data.remark.slice(0, 120));
      lastGood = i;
      log?.(`Overpass: ${host} answered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      return data.elements || [];
    } catch (e) {
      if (signal?.aborted) throw new Error('Cancelled');
      const msg = String(e?.message || e);
      errors.push(`${host}: ${msg}`);
      log?.(`Overpass: ${host} failed (${msg}), trying the next mirror`, 'warn');
    }
  }
  throw new Error(`All Overpass servers failed. Try again in a minute. (${errors.join(' | ')})`);
}

function categoryOf(tags, wanted) {
  for (const key of wanted) {
    const c = CATEGORY_BY_KEY[key];
    if (c?.osm.some(([k, re]) => tags[k] && new RegExp(`^(${re})$`).test(tags[k]))) return key;
  }
  for (const c of CATEGORIES) if (c.osm.some(([k, re]) => tags[k] && new RegExp(`^(${re})$`).test(tags[k]))) return c.key;
  return wanted[0] || null;
}

const first = (...vals) => vals.find((v) => v != null && String(v).trim() !== '')?.toString().split(';')[0].trim();

export function elementToCandidate(el, wanted, fallbackCity) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat ?? null;
  const lon = el.lon ?? el.center?.lon ?? null;
  const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
  const ref = `${el.type}/${el.id}`;
  const c = {
    key: `osm:${ref}`,
    name: first(t['name:el'], t.name, t['name:en']),
    category: categoryOf(t, wanted),
    city: first(t['addr:city'], fallbackCity) || null,
    area: first(t['addr:suburb'], t['addr:district'], t['addr:neighbourhood']) || null,
    address: street || null,
    postcode: first(t['addr:postcode']) || null,
    lat, lon,
    phone: first(t.phone, t['contact:phone'], t['contact:mobile'], t.mobile) || null,
    email: first(t.email, t['contact:email']) || null,
    website: null,
    instagram: null, facebook: null, tiktok: null,
    source: 'osm',
    source_ref: ref,
    url: `https://www.openstreetmap.org/${ref}`,
    snippet: [t.shop || t.amenity || t.craft || t.office || t.tourism || t.healthcare || t.leisure, t.opening_hours].filter(Boolean).join(' · '),
    extra: { osm_tags: pickTags(t) },
  };
  applyWebsite(c, first(t.website, t['contact:website'], t.url));
  if (t['contact:instagram'] || t.instagram) applyWebsite(c, socialUrl('instagram', t['contact:instagram'] || t.instagram));
  if (t['contact:facebook'] || t.facebook) applyWebsite(c, socialUrl('facebook', t['contact:facebook'] || t.facebook));
  if (t['contact:tiktok']) applyWebsite(c, socialUrl('tiktok', t['contact:tiktok']));
  c.website_status = websiteStatusOf(c);
  return c;
}

// contact:instagram may be a handle or a URL.
function socialUrl(platform, v) {
  const s = String(v).trim();
  if (/^https?:\/\//i.test(s) || s.includes('.com')) return s;
  const h = s.replace(/^@/, '');
  return platform === 'instagram' ? `https://instagram.com/${h}` : platform === 'tiktok' ? `https://tiktok.com/@${h}` : `https://facebook.com/${h}`;
}

function pickTags(t) {
  const keep = ['shop', 'amenity', 'craft', 'office', 'tourism', 'healthcare', 'leisure', 'cuisine', 'opening_hours', 'brand', 'operator'];
  return Object.fromEntries(keep.filter((k) => t[k]).map((k) => [k, t[k]]));
}

// Finder entry: { lat, lon, radius_km, categories, city } -> Candidate[]
export async function searchOsm({ lat, lon, radius_km = 3, categories = [], city }, { signal, log } = {}) {
  const radiusM = Math.max(200, Math.min(30000, Number(radius_km || 3) * 1000));
  const query = buildOverpassQuery(categories, { lat, lon, radiusM });
  log?.(`Searching OpenStreetMap within ${(radiusM / 1000).toFixed(1)} km for: ${categories.join(', ') || 'bakery'}`);
  const els = await overpass(query, { signal, log });
  log?.(`OpenStreetMap returned ${els.length} places`);
  // Chains ("brand" tag) are not small businesses.
  const named = els.filter((el) => el.tags?.name);
  const local = named.filter((el) => !el.tags.brand);
  if (named.length > local.length) log?.(`Skipped ${named.length - local.length} chain stores (brand tag)`);
  return local.map((el) => elementToCandidate(el, categories, city));
}
