// Finder: runs one source for a search request and returns marked, filtered candidates.
// Never inserts leads (the core import route does that).
import { CATEGORY_BY_KEY, HIGH_NEED_CATEGORIES } from '../../../shared/constants.js';
import { geocode, searchOsm } from './osm.js';
import { searchGoogle, NO_KEY_MESSAGE } from './google.js';
import { getSettings } from '../../settings.js';
import { searchSocial } from './social.js';
import { searchAi } from './ai.js';
import { searchGemi, GEMI_NO_KEY } from './gemi.js';
import { searchDirectory } from './directory.js';
import { finalizeCandidates, distanceKm, isRealSite, websiteStatusOf, isPublicBody } from './common.js';
import { checkWebPresence } from '../sitecheck.js';

export const FINDER_SOURCES = ['osm', 'google', 'social', 'ai', 'gemi', 'directory'];
// No category chosen = the trades that need a website the most (not restaurants / cafés).
const DEFAULT_CATEGORIES = HIGH_NEED_CATEGORIES;

// Validate and normalise the request body (throws 400 errors with a clear message).
export function normalizeFinderParams(b = {}) {
  const bad = (m) => Object.assign(new Error(m), { status: 400 });
  const source = String(b.source || 'osm');
  if (!FINDER_SOURCES.includes(source)) throw bad(`Unknown source "${source}". Use one of: ${FINDER_SOURCES.join(', ')}`);
  const categories = (Array.isArray(b.categories) ? b.categories : b.categories ? [b.categories] : []).map(String);
  const unknown = categories.filter((k) => !CATEGORY_BY_KEY[k]);
  if (unknown.length && source === 'osm') throw bad(`Unknown categories: ${unknown.join(', ')}`);
  const keyword = String(b.keyword || '').trim();
  // No category = the common shop types (what the form promises).
  if (!categories.length && !keyword) categories.push(...DEFAULT_CATEGORIES);
  const lat = b.lat != null && b.lat !== '' ? Number(b.lat) : null;
  const lon = b.lon != null && b.lon !== '' ? Number(b.lon) : null;
  const area = String(b.area || '').trim();
  // ΓΕΜΗ can search all of Greece; the other sources need a place.
  if ((lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) && !area && source !== 'gemi') throw bad('Give an area name or a map point (lat/lon)');
  return {
    source,
    area,
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    radius_km: Math.max(0.2, Math.min(50, Number(b.radius_km) || 3)),
    categories,
    keyword,
    platforms: Array.isArray(b.platforms) && b.platforms.length ? b.platforms : ['instagram', 'tiktok', 'facebook'],
    only_no_website: b.only_no_website !== false,
    // Map data often has no website field for shops that have a site: check each one on the web (default on).
    verify_websites: b.verify_websites !== false,
    // Claude reads the evidence of each business: is this contact really theirs, and do they need a site?
    claude_verify: b.claude_verify !== false,
    min_need: Math.max(0, Math.min(5, b.min_need != null ? Number(b.min_need) : 3)),
    // Signs of a real, active business. They apply when the source has reviews (Google).
    min_reviews: Math.max(0, Number(b.min_reviews) || 0),
    min_rating: Math.max(0, Math.min(5, Number(b.min_rating) || 0)),
    limit: Math.max(1, Math.min(1000, Number(b.limit) || 100)),
    // ΓΕΜΗ: founded in the last N days.
    days: Math.max(7, Math.min(730, Number(b.days) || 90)),
    include_chains: !!b.include_chains,
    provider: b.provider || undefined,
  };
}

export function finderTitle(p) {
  const what = [p.keyword, ...p.categories.map((k) => CATEGORY_BY_KEY[k]?.label || k)].filter(Boolean).join(', ');
  const where = p.area || (p.lat != null ? `${p.lat?.toFixed(3)}, ${p.lon?.toFixed(3)}` : 'all Greece');
  const src = { osm: 'OpenStreetMap', google: 'Google Maps', social: 'Social', ai: 'AI research', gemi: `New businesses (ΓΕΜΗ, ${p.days} days)`, directory: 'Doctors (doctoranytime)' }[p.source];
  return `${src}: ${what} in ${where}`;
}

// The job body. ctx = startJob context.
export async function runFinder(p, ctx) {
  const { signal } = ctx;
  const log = (m, level) => ctx.log(m, level);
  ctx.setTotal(3);
  let { lat, lon } = p;
  let city = p.area ? p.area.split(',')[0].trim() : null;

  if (p.source === 'google' && !getSettings().google?.places_api_key) throw new Error(NO_KEY_MESSAGE);
  if (p.source === 'gemi' && !getSettings().gemi?.api_key) throw new Error(GEMI_NO_KEY);

  // OSM and Google need a centre point.
  if ((lat == null || lon == null) && ['osm', 'google'].includes(p.source)) {
    log(`Finding "${p.area}" on the map…`);
    const g = await geocode(p.area, { signal });
    ({ lat, lon } = g);
    log(`Centre: ${g.display_name} (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
  }
  ctx.tick();
  if (signal.aborted) return null;

  let raw = [];
  const args = { ...p, lat, lon, city };
  if (p.source === 'osm') raw = await searchOsm(args, { signal, log });
  else if (p.source === 'google') raw = await searchGoogle(args, { signal, log, limit: p.limit });
  else if (p.source === 'social') raw = await searchSocial(args, { signal, log, limit: p.limit });
  else if (p.source === 'gemi') raw = await searchGemi(args, { signal, log });
  else if (p.source === 'directory') raw = await searchDirectory(args, { signal, log, limit: p.limit * 2 });
  else raw = await searchAi(args, { signal, log });
  ctx.tick();
  if (signal.aborted) return null;

  // What a listing says about itself is first-hand. What an AI answer says is only a claim: it must be proven like a search result.
  const CONTACT = ['website', 'email', 'phone', 'whatsapp', 'instagram', 'facebook', 'tiktok'];
  for (const c of raw) {
    if (p.source === 'ai') {
      for (const f of CONTACT) c[f] = null;
      c.website_status = 'none';
    } else {
      c.extra = { ...(c.extra || {}), listing: CONTACT.filter((f) => c[f]) };
    }
  }
  if (p.source === 'ai') p.verify_websites = true;

  // Closest first when we know the centre.
  if (lat != null && lon != null) {
    for (const c of raw) if (c.lat != null && c.lon != null) c.extra = { ...(c.extra || {}), distance_km: Math.round(distanceKm(lat, lon, c.lat, c.lon) * 100) / 100 };
    raw.sort((a, b) => (a.extra?.distance_km ?? 999) - (b.extra?.distance_km ?? 999));
  }
  // Dedupe and mark everything first; the filter and the limit come after the web check.
  const fin = finalizeCandidates(raw, { only_no_website: false, limit: 1000, include_chains: p.include_chains });
  const weak = (c) => (c.reviews != null && (c.reviews < p.min_reviews || (c.rating != null && c.rating < p.min_rating))) || isPublicBody(c.name);
  const all = fin.results.filter((c) => !weak(c));
  if (all.length !== fin.results.length) log(`Left out ${fin.results.length - all.length}: public services, or too few or too low reviews`);
  if (fin.stats.chains) log(`Skipped ${fin.stats.chains} chain stores / franchises`);
  const mapNoSite = all.filter((c) => !(c.website && isRealSite(c.website))).length;
  let checked = { done: 0, withSite: 0 };
  if (p.verify_websites && !signal.aborted) checked = await verifyWebsites(all, p, ctx);
  if (signal.aborted) return null;

  const noSite = all.filter((c) => !(c.website && isRealSite(c.website)));
  // With the check on, only checked businesses count as "no website".
  // (A failed search keeps the business, marked "not checked".)
  const accepted = p.claude_verify ? ['none'] : ['none', 'failed'];
  let pool = p.only_no_website ? noSite.filter((c) => !p.verify_websites || accepted.includes(c.extra?.web_check) || c.duplicate_of || c.suppressed) : all;
  // Claude judged it: not a real business, or no real need for a site.
  if (p.verify_websites && p.claude_verify) {
    const before = pool.length;
    pool = pool.filter((c) => c.duplicate_of || c.suppressed || (c.extra?.need && c.extra.need.score >= p.min_need && c.extra?.identity?.real_business !== false));
    if (before !== pool.length) log(`Claude removed ${before - pool.length} that are not active businesses or have no real need for a site (below ${p.min_need} of 5)`);
  }
  const results = pool.slice(0, p.limit);
  const stats = { found: all.length, no_website: noSite.length, map_no_website: mapNoSite, checked: checked.done, has_site_found: checked.withSite, duplicates: results.filter((c) => c.duplicate_of).length };
  const supp = results.filter((c) => c.suppressed).length;
  log(`Found ${stats.found} businesses. The map data shows ${mapNoSite} without a website` +
    (p.verify_websites ? `; the web check found a website for ${checked.withSite} of the ${checked.done} checked` : '') +
    `. Showing ${results.length}${p.only_no_website ? ' with no website (or only social pages)' : ''}. ${stats.duplicates} already in your leads, ${supp} on the do-not-contact list.`);
  ctx.tick();
  return { results, stats };
}

// Check "no website" candidates on the web, closest first, until `limit` of them really have no site.
async function verifyWebsites(all, p, ctx) {
  const { signal } = ctx;
  const queue = all.filter((c) => !(c.website && isRealSite(c.website)) && !c.duplicate_of && !c.suppressed);
  const need = p.only_no_website ? p.limit : Math.min(p.limit, queue.length);
  const cap = Math.min(queue.length, 300, Math.max(need * 3, need + 20));
  if (!cap) return { done: 0, withSite: 0 };
  ctx.log(`Checking on the web which ones really have no website (up to ${cap}${p.claude_verify ? ', with Claude' : ''})…`);
  ctx.setTotal(3 + cap);
  let next = 0;
  let confirmed = 0;
  let withSite = 0;
  let done = 0;
  let failedSearch = 0;
  const worker = async () => {
    while (next < cap && confirmed < need && !signal.aborted) {
      const c = queue[next++];
      let r;
      try {
        r = await checkWebPresence(c, { signal, claude: p.claude_verify, log: (m, level) => { if (level === 'warn') ctx.log(`${c.name}: ${m}`, 'warn'); } });
      } catch (e) {
        if (signal.aborted) return;
        r = { website: null, searched: false };
      }
      done++;
      ctx.tick();
      if (!r.searched && !r.website) failedSearch++;
      c.instagram ||= r.instagram;
      c.facebook ||= r.facebook;
      c.tiktok ||= r.tiktok;
      c.phone ||= r.phone;
      c.email ||= r.email;
      if (r.platforms?.length) c.extra = { ...(c.extra || {}), platforms: r.platforms };
      if (r.identity) c.extra = { ...(c.extra || {}), identity: r.identity, found: r.found };
      if (r.need) c.extra = { ...(c.extra || {}), need: r.need };
      if (r.website) {
        withSite++;
        c.website = r.website;
        c.website_status = 'unknown';
        c.extra = { ...(c.extra || {}), web_check: 'has_site', website_found_by: r.how };
        ctx.log(`${c.name}: has a website (${r.website})`);
      } else if (r.possible_site) {
        // It looks like theirs but there is no proof: do not call it "no website", and do not write it as theirs.
        c.website_status = 'unknown';
        c.extra = { ...(c.extra || {}), web_check: 'maybe_site', possible_site: r.possible_site };
        ctx.log(`${c.name}: maybe has a website (${r.possible_site}), left out`);
      } else {
        c.website_status = r.searched ? websiteStatusOf(c) : 'unknown';
        c.extra = { ...(c.extra || {}), web_check: r.searched ? 'none' : 'failed' };
        if (r.searched) confirmed++;
      }
      if (done % 10 === 0) ctx.log(`Checked ${done}: ${withSite} have a website, ${confirmed} really have none`);
    }
  };
  await Promise.all(Array.from({ length: p.claude_verify ? 3 : 4 }, worker));
  if (failedSearch) ctx.log(`${failedSearch} checks could not search the web (search service busy?); they are marked "Not checked"`, 'warn');
  ctx.log(`Web check done: ${done} checked, ${withSite} have a website, ${confirmed} really have none`);
  return { done, withSite };
}
