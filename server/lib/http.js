// Small fetch helpers with timeouts and a browser-like user agent.
export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
export const BOT_UA = 'AgoraLeads/1.0 (local lead research tool)';

export async function fetchWithTimeout(url, { timeout = 15000, signal, headers = {}, ...opts } = {}) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error(`Timeout after ${timeout} ms`)), timeout);
  const onAbort = () => ac.abort(signal.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await fetch(url, { redirect: 'follow', ...opts, headers: { 'user-agent': BROWSER_UA, ...headers }, signal: ac.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchJson(url, opts = {}) {
  const r = await fetchWithTimeout(url, { ...opts, headers: { accept: 'application/json', ...(opts.headers || {}) } });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!r.ok) {
    const msg = data?.error?.message || data?.error || text.slice(0, 300);
    const err = new Error(`HTTP ${r.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
    err.status = r.status;
    throw err;
  }
  if (data === null) throw new Error('Response is not JSON');
  return data;
}

// Returns { ok, status, url (final), html, ms, headers, error }
export async function fetchPage(url, { timeout = 15000, signal, maxBytes = 2_500_000 } = {}) {
  const t0 = Date.now();
  try {
    const r = await fetchWithTimeout(url, { timeout, signal, headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'el-GR,el;q=0.9,en;q=0.8' } });
    const buf = Buffer.from(await r.arrayBuffer());
    const html = buf.subarray(0, maxBytes).toString('utf8');
    return { ok: r.ok, status: r.status, url: r.url, html, bytes: buf.length, ms: Date.now() - t0, headers: Object.fromEntries(r.headers) };
  } catch (e) {
    return { ok: false, status: 0, url, html: '', bytes: 0, ms: Date.now() - t0, headers: {}, error: String(e?.cause?.code || e?.message || e) };
  }
}

export const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Error('Cancelled')); }, { once: true });
  });
