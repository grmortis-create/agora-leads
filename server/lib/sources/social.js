// Social source: business profiles on Instagram / TikTok / Facebook found through web search
// ("site:instagram.com ζαχαροπλαστείο Θεσσαλονίκη"). Sequential queries with a small delay.
import { sleep } from '../http.js';
import { webSearch } from '../search.js';
import { normalizeName, normalizeUrl } from '../../db.js';
import { CATEGORY_BY_KEY } from '../../../shared/constants.js';
import { socialFromUrl, isRealSite, parseCount, greeklish } from './common.js';
import { emailsIn, phonesIn } from '../enrich.js';

const PLATFORMS = ['instagram', 'tiktok', 'facebook'];

function queryFor(platform, word, city) {
  if (platform === 'instagram') return `site:instagram.com ${word} ${city}`.trim();
  if (platform === 'tiktok') return `site:tiktok.com "@" ${word} ${city}`.trim();
  return `site:facebook.com ${word} ${city}`.trim();
}

function isRelevant(text, stems) {
  const n = normalizeName(text);
  const g = greeklish(text);
  if (stems.some((st) => n.includes(st) || g.includes(greeklish(st)))) return true;
  return /[Ͱ-Ͽ]/.test(text); // a Greek-language profile is likely a Greek business
}

const stemsOf = (words) => words.flatMap((w) => normalizeName(w).split(' ')).filter((t) => t.length >= 4).map((t) => t.slice(0, Math.max(4, t.length - 2)));

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// A domain in a bio ("www.x.gr", "x.com/shop"), not part of an @mention or of a longer word.
const DOMAIN_RE = /(?<![@\w.-])((?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]{1,62}\.(?:gr|com|eu|net|shop|store|online|site|org|info|cy)(?![\w-]|\.\w)(?:\/[^\s"'”)]*)?)/i;

// Parse one search result into a candidate (or null).
export function resultToCandidate(r, { platform, category, city }) {
  const prof = socialFromUrl(r.url);
  if (!prof || prof.platform !== platform) return null;
  const title = String(r.title || '');
  const snippet = String(r.snippet || '');
  // A TikTok video result: the title is the video caption, the account is in the snippet.
  const isVideo = platform === 'tiktok' && /\/video\/|\/photo\//.test(r.url);
  let name = '';
  const vm = snippet.match(/(?:Βίντεο TikTok από|TikTok video from)\s+(.+?)\s*\(@\s*([^)]+)\)/i);
  const m = title.match(/^(.*?)\s*\(@/);
  if (isVideo) name = vm ? vm[1] : '';
  else if (m) name = m[1];
  else name = title.split(/\s+[|•·–-]\s+/)[0];
  name = name.replace(/\s*(\.\.\.|…)\s*$/, '');
  name = name.replace(/\s*(on Instagram|on TikTok|\| TikTok|\| Facebook|- Facebook|Facebook)\s*$/i, '').replace(/^["'«]|["'»]$/g, '').trim();
  if (/^(instagram|tiktok|facebook|log in|login|σύνδεση)$/i.test(name)) name = '';
  if (!name) name = prof.handle || '';
  if (!name || name.length > 120) return null;

  // Followers; page likes count only for Facebook (on TikTok / Instagram posts they are likes of one video).
  const fm = snippet.match(/([\d.,]+\s*[KkMm]?)\+?\s*(?:followers|ακόλουθοι|ακολούθους)/i) ||
    (platform === 'facebook' ? snippet.match(/([\d.,]+\s*[KkMm]?)\s*(?:likes|μου αρέσει)/i) : null);
  const followers = fm ? parseCount(fm[1]) : null;
  const bioM = snippet.match(/on (?:Instagram|TikTok)\s*[:|]\s*["“]?([\s\S]*?)["”]?$/i);
  const bio = (bioM ? bioM[1] : snippet).trim();

  const c = {
    key: `${platform}:${prof.handle || prof.url.toLowerCase()}`,
    name,
    category,
    city: city || null,
    instagram: platform === 'instagram' ? prof.handle : null,
    tiktok: platform === 'tiktok' ? prof.handle : null,
    facebook: platform === 'facebook' ? prof.url : null,
    followers,
    email: emailsIn(bio)[0] || null,
    phone: phonesIn(bio)[0] || null,
    website: null,
    source: platform,
    source_ref: prof.handle || prof.url,
    url: prof.url,
    snippet: bio.slice(0, 500),
    website_status: 'social_only',
    extra: { search_title: title },
  };
  // A domain in the bio means they do have some website: keep it, the audit decides how good it is.
  const dm = bio.replace(EMAIL_RE, ' ').match(DOMAIN_RE);
  if (dm && isRealSite(dm[1]) && !/instagram|tiktok|facebook|linktr/i.test(dm[1])) {
    c.website = normalizeUrl(dm[1]);
    c.website_status = 'unknown';
  }
  return c;
}

// { area, categories, keyword, platforms } -> Candidate[]
export async function searchSocial({ area = '', categories = [], keyword = '', platforms = PLATFORMS }, { signal, log, limit = 100 } = {}) {
  const plats = (platforms?.length ? platforms : PLATFORMS).filter((p) => PLATFORMS.includes(p));
  const city = String(area || '').split(',')[0].trim();
  const jobs = [];
  for (const k of categories.length ? categories : [null]) {
    const cat = k ? CATEGORY_BY_KEY[k] : null;
    const words = keyword ? [keyword, ...(cat ? cat.el.slice(0, 1) : [])] : cat ? cat.el : [];
    if (!words.length) continue;
    const stems = stemsOf([...words, ...(cat?.el || []), city]);
    for (const p of plats) for (const w of words) jobs.push({ platform: p, word: w, category: k, stems });
  }
  if (!jobs.length) throw Object.assign(new Error('Pick a category or type a keyword'), { status: 400 });

  const out = new Map();
  let skipped = 0;
  for (const [i, j] of jobs.entries()) {
    if (signal?.aborted || out.size >= limit * 1.5) break;
    const q = queryFor(j.platform, j.word, city);
    let results = [];
    try {
      results = await webSearch(q, { signal, limit: 20 });
    } catch (e) {
      if (signal?.aborted) break;
      log?.(`Search failed for "${q}": ${e.message}`, 'warn');
      if (i === 0 && /No web search provider|Studio/i.test(e.message)) throw e;
      continue;
    }
    let added = 0;
    for (const r of results) {
      const c = resultToCandidate(r, { platform: j.platform, category: j.category, city });
      if (!c) continue;
      if (!isRelevant(`${c.name} ${c.source_ref} ${c.snippet}`, j.stems)) { skipped++; continue; }
      if (!out.has(c.key)) { out.set(c.key, c); added++; }
    }
    log?.(`"${q}": ${results.length} results, ${added} new profiles`);
    if (i < jobs.length - 1) await sleep(700, signal).catch(() => {});
  }
  if (skipped) log?.(`Skipped ${skipped} profiles that do not look related to the search`);
  return [...out.values()];
}
