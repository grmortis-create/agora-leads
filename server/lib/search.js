// Web search through the configured providers, in order: local Studio service, SearXNG, Brave API.
//   const results = await webSearch('site:instagram.com ζαχαροπλαστείο Θεσσαλονίκη', { limit: 10 });
//   -> [{ title, url, snippet }]
import { getSettings } from '../settings.js';
import { fetchJson, fetchWithTimeout } from './http.js';

const trimSlash = (s) => String(s || '').replace(/\/+$/, '');

const PROVIDERS = [
  {
    key: 'studio',
    label: 'Studio web search (local)',
    configured: (s) => !!s.studio_url,
    async search(q, s, { signal, limit }) {
      const url = `${trimSlash(s.studio_url)}/api/web/search?q=${encodeURIComponent(q)}`;
      const data = await fetchJson(url, { timeout: 30000, signal });
      if (data.ok === false) throw new Error(data.error || 'Studio search failed');
      return (data.results || []).slice(0, limit);
    },
  },
  {
    key: 'searxng',
    label: 'SearXNG',
    configured: (s) => !!s.searxng_url,
    async search(q, s, { signal, limit }) {
      const url = `${trimSlash(s.searxng_url)}/search?format=json&language=el-GR&q=${encodeURIComponent(q)}`;
      const data = await fetchJson(url, { timeout: 20000, signal });
      return (data.results || []).slice(0, limit).map((r) => ({ title: r.title, url: r.url, snippet: r.content || '' }));
    },
  },
  {
    key: 'brave',
    label: 'Brave Search API',
    configured: (s) => !!s.brave_api_key,
    async search(q, s, { signal, limit }) {
      const url = `https://api.search.brave.com/res/v1/web/search?country=GR&search_lang=el&count=${Math.min(20, limit)}&q=${encodeURIComponent(q)}`;
      const data = await fetchJson(url, { timeout: 20000, signal, headers: { 'X-Subscription-Token': s.brave_api_key } });
      return (data.web?.results || []).slice(0, limit).map((r) => ({ title: r.title, url: r.url, snippet: stripTags(r.description || '') }));
    },
  },
];

const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// Search engines sometimes return their own redirect links; unwrap them to the real URL.
export function unwrapUrl(raw) {
  const s = String(raw || '').trim();
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'bing.com' && u.pathname.startsWith('/ck/')) {
      const b64 = (u.searchParams.get('u') || '').replace(/^a1/, '').replace(/-/g, '+').replace(/_/g, '/');
      const dec = Buffer.from(b64, 'base64').toString('utf8');
      if (/^https?:\/\//.test(dec)) return dec;
    }
    if (/duckduckgo\.com$/.test(host) && u.pathname.startsWith('/l/')) return u.searchParams.get('uddg') || s;
    if (/google\.[a-z.]+$/.test(host) && u.pathname === '/url') return u.searchParams.get('q') || u.searchParams.get('url') || s;
  } catch { /* not a URL */ }
  return s;
}

function clean(results) {
  const seen = new Set();
  const out = [];
  for (const r of results || []) {
    const url = unwrapUrl(r?.url);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ title: stripTags(r.title || '').trim(), url, snippet: stripTags(r.snippet || '').replace(/\s+/g, ' ').trim() });
  }
  return out;
}

// Tries the configured providers in order; returns the first non-empty result list.
// Throws only when every provider failed (an empty result is not an error).
export async function webSearch(query, { signal, limit = 10 } = {}) {
  const s = getSettings().search || {};
  const active = PROVIDERS.filter((p) => p.configured(s));
  if (!active.length) throw new Error('No web search provider configured. Set the Studio URL, a SearXNG URL or a Brave API key in Settings → Search.');
  const errors = [];
  let empty = false;
  for (const p of active) {
    if (signal?.aborted) throw new Error('Cancelled');
    try {
      const res = clean(await p.search(query, s, { signal, limit }));
      if (res.length) return res;
      empty = true;
    } catch (e) {
      if (signal?.aborted) throw new Error('Cancelled');
      errors.push(`${p.key}: ${e.message}`);
    }
  }
  if (empty) return [];
  throw new Error(`Web search failed (${errors.join(' | ')}). Is the Studio service running on ${s.studio_url || '(not set)'}?`);
}

// Which search providers are configured and reachable: [{ key, label, configured, available, detail }]
export async function searchProviders() {
  const s = getSettings().search || {};
  return Promise.all(PROVIDERS.map(async (p) => {
    const configured = p.configured(s);
    if (!configured) return { key: p.key, label: p.label, configured, available: false, detail: 'Not configured' };
    if (p.key === 'brave') return { key: p.key, label: p.label, configured, available: true, detail: 'API key set' };
    const base = p.key === 'studio' ? s.studio_url : s.searxng_url;
    try {
      const r = await fetchWithTimeout(trimSlash(base) + '/', { timeout: 3000 });
      return { key: p.key, label: p.label, configured, available: r.status < 500, detail: `${base} (HTTP ${r.status})` };
    } catch (e) {
      return { key: p.key, label: p.label, configured, available: false, detail: `${base} unreachable (${e.cause?.code || e.message})` };
    }
  }));
}
