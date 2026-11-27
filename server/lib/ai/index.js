// One entry point for every AI call: picks a provider by task, falls back, extracts JSON.
//
//   const { text, data, provider, model, ms } = await runAI({ task: 'pitch', prompt, json: true });
import { getSettings } from '../../settings.js';
import claude from './claude.js';
import geminiCli from './gemini_cli.js';
import opencode from './opencode.js';
import { geminiApi, openaiCompat, ollama } from './http_providers.js';
import { extractJson } from './util.js';

export { extractJson } from './util.js';

const PROVIDERS = [claude, geminiCli, opencode, geminiApi, openaiCompat, ollama];
const BY_KEY = Object.fromEntries(PROVIDERS.map((p) => [p.key, p]));
export const PROVIDER_KEYS = PROVIDERS.map((p) => p.key);

const cfgOf = (key, settings = getSettings()) => settings.ai?.[key] || {};

function describe(p, settings) {
  const cfg = cfgOf(p.key, settings);
  let info;
  try { info = p.info(cfg); } catch (e) { info = { available: false, detail: String(e.message || e) }; }
  const label = p.key === 'openai_compat' && cfg.label ? `${cfg.label} (OpenAI-compatible)` : p.label;
  return {
    key: p.key,
    label,
    kind: p.kind,
    enabled: cfg.enabled !== false,
    available: !!info.available,
    ready: info.ready ?? !!info.available,
    detail: info.detail || '',
    free: p.free,
    web: p.web,
    model: info.model || cfg.model || '',
  };
}

export async function listProviders() {
  const settings = getSettings();
  // `ready` = installed AND usable now (e.g. Gemini CLI is installed but needs a Google login first).
  return PROVIDERS.map((p) => {
    const d = describe(p, settings);
    return { ...d, ready: d.available && d.ready !== false };
  });
}

export function getProvider(key) {
  return BY_KEY[key] || null;
}

function defaultFor(task, web, settings) {
  const ai = settings.ai || {};
  if (task === 'classify') return ai.classify_provider || ai.default_provider;
  if (task === 'research' || task === 'enrich' || web) return ai.research_provider || ai.default_provider;
  return ai.default_provider;
}

// Ordered candidate providers: chosen one first, then (with fallback) the other usable ones.
function plan({ task, provider, web, fallback }, settings) {
  const all = PROVIDERS.map((p) => describe(p, settings));
  const usable = all.filter((d) => d.enabled && d.available && d.ready);
  const first = provider || defaultFor(task, web, settings);
  const order = [];
  const chosen = all.find((d) => d.key === first);
  if (chosen) order.push(chosen);
  if (fallback) {
    const rest = usable.filter((d) => d.key !== first);
    // With web: true, providers with web access first; the others after (results may be less reliable).
    rest.sort((a, b) => (web ? Number(b.web) - Number(a.web) : 0) || Number(b.free) - Number(a.free));
    order.push(...rest);
  }
  return { order, first, all };
}

const JSON_RULE = '\n\nReturn ONLY valid JSON, no explanation and no markdown code fences.';

export async function runAI({
  task = 'pitch', prompt, system, provider, json = false, web = false, timeoutMs = 120000, signal, onLog, fallback,
} = {}) {
  if (!prompt || !String(prompt).trim()) throw new Error('Empty prompt');
  const settings = getSettings();
  // `fallback: false` (e.g. the provider test) pins the call to one provider.
  const useFallback = fallback ?? settings.ai?.fallback !== false;
  const { order, first } = plan({ task, provider, web, fallback: useFallback }, settings);
  const log = (m, level) => { try { onLog?.(m, level); } catch { /* log must never break a call */ } };
  if (!order.length) {
    const why = first ? `Unknown provider "${first}".` : 'No AI provider is available.';
    throw Object.assign(new Error(`${why} Open Settings → AI and enable one (opencode, Claude Code, Gemini, or an API key).`), { status: 400 });
  }

  const errors = [];
  for (const [i, d] of order.entries()) {
    if (signal?.aborted) throw new Error('Cancelled');
    if (!d.enabled || !d.available || !d.ready) {
      errors.push(`${d.key}: ${d.enabled ? d.detail || 'not available' : 'disabled in Settings → AI'}`);
      if (!useFallback) break;
      continue;
    }
    const p = BY_KEY[d.key];
    const t0 = Date.now();
    try {
      if (i > 0) log(`Trying ${d.label}…`, 'warn');
      const r = await p.run({
        prompt: json ? String(prompt) + JSON_RULE : String(prompt),
        system,
        web: web && p.web,
        json,
        timeoutMs,
        signal,
        onLog: (m) => log(m, 'ai'),
        cfg: cfgOf(d.key, settings),
      });
      const out = { text: String(r.text || '').trim(), provider: d.key, model: r.model || d.model, ms: Date.now() - t0 };
      if (json) {
        out.data = extractJson(out.text);
        if (out.data === undefined) throw new Error('The answer was not valid JSON');
      }
      log(`${d.label} answered in ${(out.ms / 1000).toFixed(1)} s`, 'ai');
      return out;
    } catch (e) {
      if (signal?.aborted) throw new Error('Cancelled');
      const msg = String(e?.message || e);
      errors.push(`${d.key}: ${msg}`);
      log(`${d.label} failed: ${msg}`, 'warn');
      if (!useFallback) break;
    }
  }
  const err = new Error(`AI call failed. ${errors.join(' | ')}`);
  err.status = 502;
  throw err;
}

// Models for the settings UI. CLIs return their configured model(s).
export async function listModels(key) {
  const p = BY_KEY[key];
  if (!p) throw Object.assign(new Error(`Unknown provider "${key}"`), { status: 400 });
  return p.models ? await p.models(cfgOf(key)) : [cfgOf(key).model].filter(Boolean);
}
