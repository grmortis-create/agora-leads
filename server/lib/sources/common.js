// Helpers shared by the finder sources: social URLs, website classification, candidate clean-up.
import { findDuplicate, isSuppressed, normalizeName, normalizeUrl } from '../../db.js';
import { CATEGORIES, CATEGORY_BY_KEY } from '../../../shared/constants.js';

const IG_RESERVED = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'tv', 'accounts', 'direct', 'about', 'developer', 'legal', 'web', 'popular', 'tags', 'locations']);
const FB_RESERVED = new Set(['sharer', 'sharer.php', 'plugins', 'tr', 'dialog', 'share', 'watch', 'events', 'photo', 'photo.php', 'photos', 'login', 'login.php', 'help', 'policies', 'privacy', 'legal', 'hashtag', 'search', 'story.php', 'permalink.php', 'marketplace', 'gaming', 'reel', 'videos', 'business', 'ads', 'l.php', 'home.php', 'people', 'pages', 'media', 'public', 'directory', 'groups', 'friends', 'messages', 'notifications', 'settings', 'bookmarks', 'recover', 'reg', 'r.php', 'sem_campaigns', 'watchparty', 'fundraisers', 'offers', 'stories', 'live', 'lite', 'pg']);
const TT_RESERVED = new Set(['discover', 'tag', 'music', 'foryou', 'explore', 'search', 'login', 'legal', 'about']);

function parse(u) {
  try { return new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); } catch { return null; }
}

// -> { platform, handle?, url } for a profile URL, or null (posts, share links, other sites).
export function socialFromUrl(raw) {
  const u = parse(String(raw || '').trim());
  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|web|el-gr|el|business)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  if (host === 'instagram.com' || host === 'instagr.am') {
    const h = parts[0];
    if (!h || IG_RESERVED.has(h.toLowerCase()) || !/^[A-Za-z0-9._]{1,30}$/.test(h)) return null;
    return { platform: 'instagram', handle: h.toLowerCase(), url: `https://www.instagram.com/${h.toLowerCase()}/` };
  }
  if (host === 'tiktok.com') {
    const h = parts[0];
    if (!h || !h.startsWith('@')) return null;
    const handle = h.slice(1).toLowerCase();
    if (!/^[a-z0-9._]{2,24}$/.test(handle) || TT_RESERVED.has(handle)) return null;
    return { platform: 'tiktok', handle, url: `https://www.tiktok.com/@${handle}` };
  }
  if (host === 'facebook.com' || host === 'fb.com' || host === 'fb.me') {
    if (parts[0] === 'profile.php' && u.searchParams.get('id')) {
      return { platform: 'facebook', url: `https://www.facebook.com/profile.php?id=${u.searchParams.get('id')}` };
    }
    let p = parts[0];
    if (p === 'pages' && parts.length >= 2) {
      // /pages/Name/12345 or /pages/category/Name-12345
      return { platform: 'facebook', url: `https://www.facebook.com/${parts.slice(0, 3).join('/')}` };
    }
    if (p === 'p' && parts[1]) p = parts.slice(0, 2).join('/'); // new style /p/Name-1000123
    if (!p || FB_RESERVED.has(p.toLowerCase()) || p.startsWith('groups')) return null;
    if (!/^[\p{L}\p{N}._\-/]+$/u.test(p)) return null;
    return { platform: 'facebook', url: `https://www.facebook.com/${p}` };
  }
  return null;
}

// Hosts that are not a real business website (social profiles, link pages, maps).
const NOT_A_SITE = /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com|tiktok\.com|linktr\.ee|linkin\.bio|beacons\.ai|wa\.me|whatsapp\.com|google\.[a-z.]+|goo\.gl|g\.page|maps\.app\.goo\.gl|youtube\.com|twitter\.com|x\.com|linkedin\.com|pinterest\.[a-z.]+|tripadvisor\.[a-z.]+|e-food\.gr|efood\.gr|wolt\.(?:com|gr)|booking\.com|airbnb\.[a-z.]+|vrisko\.gr|xo\.gr|bing\.com|yelp\.[a-z.]+)$/i;

export function isRealSite(url) {
  const u = parse(String(url || '').trim());
  if (!u || !u.hostname.includes('.')) return false;
  return !NOT_A_SITE.test(u.hostname.toLowerCase());
}

// Put a raw website value in the right field: real site -> website, social -> instagram/facebook/tiktok.
export function applyWebsite(c, raw) {
  if (!raw) return c;
  const s = socialFromUrl(raw);
  if (s) {
    if (s.platform === 'instagram') c.instagram ||= s.handle;
    if (s.platform === 'tiktok') c.tiktok ||= s.handle;
    if (s.platform === 'facebook') c.facebook ||= s.url;
    return c;
  }
  if (isRealSite(raw)) c.website ||= normalizeUrl(raw) || raw;
  return c;
}

export function websiteStatusOf(c) {
  if (c.website && isRealSite(c.website)) return 'unknown';
  return c.instagram || c.facebook || c.tiktok ? 'social_only' : 'none';
}

// "3,893" / "2.3K" / "1,2 χιλ." / "1.2M" -> number
export function parseCount(s) {
  if (s == null) return null;
  const m = String(s).trim().match(/^([\d.,]+)\s*([KkMm]|χιλ|εκ)?/);
  if (!m) return null;
  let num = m[1];
  const unit = (m[2] || '').toLowerCase();
  if (unit) num = num.replace(',', '.');
  else num = num.replace(/[.,](?=\d{3}\b)/g, '');
  let v = parseFloat(num);
  if (!Number.isFinite(v)) return null;
  if (unit === 'k' || unit === 'χιλ') v *= 1000;
  if (unit === 'm' || unit === 'εκ') v *= 1_000_000;
  return Math.round(v);
}

// Greek -> Latin, so "ζαχαροπλαστείο" also matches handles like "zaxaroplasteio".
const GL = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', τ: 't', υ: 'y', φ: 'f', χ: 'x', ψ: 'ps', ω: 'o' };
export const greeklish = (s) => normalizeName(s).replace(/[α-ω]/g, (c) => GL[c] || c);

// Spelling-tolerant Latin key of one word: "Αρχονταρίκι", "Arxontariki", "Arkhontariki" -> same key.
const latinKey = (t) => greeklish(t)
  .replace(/kh|ch/g, 'x').replace(/th/g, 't').replace(/ph/g, 'f')
  .replace(/oy|ou/g, 'u').replace(/(ei|oi|y|h)/g, 'i').replace(/w/g, 'o').replace(/b/g, 'v')
  .replace(/(.)\1+/g, '$1');

const tokens = (s) => greeklish(s).split(' ').filter((t) => t.length > 1).map(latinKey);

// The business name without fancy Unicode fonts, emoji and the "| descriptors" of Instagram names:
// "𝘼𝙣𝙞𝙢𝙪𝙨 𝘿𝙖𝙮 𝙎𝙥𝙖" -> "Animus Day Spa", "Kallistèa Κεριά | Αρωματικά | Δώρα" -> "Kallistèa Κεριά".
export function coreName(name) {
  const s = String(name || '').normalize('NFKC').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}®™©]/gu, ' ');
  const parts = s.split(/\s+[|•·–—/-]\s+|\s*[|•·,]\s*/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length >= 3);
  return parts[0] || s.replace(/\s+/g, ' ').trim();
}

// Chains / franchises / brand stores found in Greek cities (start of the name).
const CHAINS = [
  "goody's", 'goodys', 'everest', 'coffee island', 'mikel', 'starbucks', 'gregorys', 'γρηγόρης', 'flocafe', 'coffee berry', 'coffeeway', 'grigoris',
  'jumbo', 'hondos', 'sephora', 'douglas', 'kiko', 'zara', 'massimo dutti', 'h&m', 'bershka', 'pull&bear', 'pull & bear', 'stradivarius',
  'mango', 'yamamay', 'calzedonia', 'intimissimi', 'tezenis', 'tissot', 'swatch', 'pandora', 'wolford', 'benetton', 'lacoste', 'nike', 'adidas',
  'zara home', 'ikea', 'leroy merlin', 'praktiker', 'plaisio', 'kotsovolos', 'κωτσόβολος', 'πλαίσιο', 'cosmote', 'vodafone',
  'lidl', 'ab βασιλόπουλος', 'βασιλόπουλος', 'σκλαβενίτης', 'μασούτης', 'my market', 'κρητικός', 'γαλαξίας', 'eurospar',
  'kfc', "mcdonald's", 'mcdonalds', 'burger king', "domino's", 'pizza fan', 'telepizza', 'pizza hut', 'subway', 
  'bakalikon', 'vergina', 'kotsovolos', 'germanos', 'γερμανός', 'eurobank', 'πειραιώς', 'alpha bank', 'εθνική τράπεζα', 
  'flying tiger', 'accessorize', 'parfois', 'tally weijl', 'celestino', 'toi&moi', 'toi & moi', 'lynne', 'bsb', 'funky buddha', 
  'regalinas', 'hellenic duty free', 'hertz', 'sixt', 'europcar', 'avis', 'avin', 'revoil', 'aegean',
];
const CHAIN_KEYS = CHAINS.map((c) => normalizeName(c)).filter(Boolean);
// Public services and big institutions are not clients for a freelancer.
const PUBLIC_BODY = /(^|[^α-ωa-z])(ι\.?κ\.?α\.?|ε\.?ο\.?π\.?υ\.?υ\.?|ε\.?φ\.?κ\.?α\.?|π\.?ε\.?δ\.?υ\.?|τ\.?ο\.?μ\.?υ\.?|κ\.?ε\.?π\.?|κέντρο υγείας|κεντρο υγειας|νοσοκομείο|νοσοκομειο|γενικό νοσ|γενικο νοσ|δήμος|δημος|περιφέρεια|περιφερεια|πανεπιστήμιο|πανεπιστημιο|hospital|municipality|university)([^α-ωa-z]|$)/i;
export const isPublicBody = (name) => PUBLIC_BODY.test(String(name || ''));

export function isChainName(name) {
  const k = normalizeName(coreName(name));
  return CHAIN_KEYS.some((c) => k === c || k.startsWith(`${c} `));
}

// Handle without dots / underscores: "animus_massage" -> "animusmassage"
export const handleKey = (h) => String(h || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9]/g, '');

// Whole text in a spelling-tolerant Latin form, for "does this text mention the street / city" checks.
export const looseLatin = (s) => greeklish(s).split(' ').map(latinKey).join(' ');

// Category words ("ζαχαροπλαστείο", "bakery") say nothing about which business it is.
const GENERIC = new Set([
  ...CATEGORIES.flatMap((c) => [...c.el, c.en, c.label]),
  'shop', 'store', 'official', 'greece', 'ελλαδα', 'καταστημα', 'eshop', 'online', 'home', 'αρχικη', 'σελιδα',
].flatMap((w) => tokens(w)).filter((t) => t.length > 2));

// Also spelling variants of a trade word: "Ζαχαροπλαστείον" (old spelling) = "ζαχαροπλαστείο".
const GENERIC_LONG = [...GENERIC].filter((g) => g.length >= 6);
const isGeneric = (t) => GENERIC.has(t) || (t.length >= 7 && GENERIC_LONG.some((g) => t.startsWith(g) && t.length - g.length <= 2));

function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// A name that identifies a business on its own: two real words, or one long one ("Αρχονταρίκι", not "Τάσσης").
export function isDistinctiveName(name) {
  const d = tokens(name).filter((t) => !isGeneric(t));
  return d.length >= 2 || d.some((t) => t.length >= 9);
}

// How much of business name `a` appears in text `b` (a title or handle), 0..1.
// Accent-, Greeklish- and typo-tolerant; generic category words are ignored when the name has others.
export function nameSimilarity(a, b) {
  const all = tokens(a);
  const distinct = all.filter((t) => !isGeneric(t));
  const ta = distinct.length ? distinct : all;
  const tb = tokens(b);
  if (!ta.length || !tb.length) return 0;
  const joined = tb.join('');
  let hit = 0;
  for (const t of ta) {
    const ok = tb.some((u) => u === t || (t.length >= 5 && u.length >= 5 && (u.includes(t) || t.includes(u))) || (t.length >= 5 && lev(t, u) <= Math.floor(t.length / 5)))
      || (t.length >= 4 && joined.includes(t));
    if (ok) hit++;
  }
  return hit / ta.length;
}

export const distanceKm = (aLat, aLon, bLat, bLon) =>
  Math.hypot((aLat - bLat) * 111.2, (aLon - bLon) * 111.2 * Math.cos(((aLat + bLat) / 2) * Math.PI / 180));

export const categoryLabel = (key) => CATEGORY_BY_KEY[key]?.label || key || '';

// Dedupe by key, mark duplicates / suppressed, apply only_no_website and limit.
// Returns { results, stats: { found, no_website, duplicates } }.
export function finalizeCandidates(list, { only_no_website = true, limit = 100, include_chains = false } = {}) {
  const seen = new Map();
  for (const c of list) {
    if (!c?.name || !c.key) continue;
    if (!seen.has(c.key)) seen.set(c.key, c);
    else mergeInto(seen.get(c.key), c);
  }
  let all = [...seen.values()];
  // Chains and franchises are not clients for a freelancer: known names, or one name at 3+ addresses.
  const counts = new Map();
  for (const c of all) {
    const k = normalizeName(coreName(c.name));
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  let chains = 0;
  for (const c of all) {
    const k = normalizeName(coreName(c.name));
    if (isChainName(c.name) || (k.length >= 3 && counts.get(k) >= 3)) {
      c.extra = { ...(c.extra || {}), chain: true };
      chains++;
    }
  }
  if (!include_chains) all = all.filter((c) => !c.extra?.chain);
  for (const c of all) {
    c.website_status = c.website_status && c.website_status !== 'none' && c.website_status !== 'social_only' && c.website_status !== 'unknown'
      ? c.website_status
      : websiteStatusOf(c);
    try { c.duplicate_of = findDuplicate(c); } catch { c.duplicate_of = null; }
    try { c.suppressed = isSuppressed(c); } catch { c.suppressed = false; }
  }
  const found = all.length;
  const noSite = all.filter((c) => !(c.website && isRealSite(c.website)));
  if (only_no_website) all = noSite;
  const lim = Math.max(1, Math.min(1000, Number(limit) || 100));
  const results = all.slice(0, lim);
  return { results, stats: { found, no_website: noSite.length, duplicates: results.filter((c) => c.duplicate_of).length, chains } };
}

function mergeInto(a, b) {
  for (const [k, v] of Object.entries(b)) {
    if (v == null || v === '') continue;
    if (k === 'extra') a.extra = { ...(v || {}), ...(a.extra || {}) };
    else if (a[k] == null || a[k] === '') a[k] = v;
  }
}
