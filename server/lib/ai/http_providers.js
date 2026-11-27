// HTTP API providers: Google AI Studio (Gemini API), any OpenAI-compatible API, local Ollama.
import { fetchJson } from '../http.js';

const trimSlash = (s) => String(s || '').replace(/\/+$/, '');

export const geminiApi = {
  key: 'gemini_api',
  label: 'Gemini API (Google AI Studio)',
  kind: 'api',
  free: true,
  web: true, // Google Search grounding tool

  info(cfg = {}) {
    const ok = !!cfg.api_key;
    return {
      available: ok,
      model: cfg.model || 'gemini-2.5-flash',
      detail: ok ? 'API key set' : 'Get a free key at https://aistudio.google.com/apikey and paste it in Settings → AI.',
    };
  },

  async run({ prompt, system, web, json, timeoutMs, signal, cfg = {} }) {
    if (!cfg.api_key) throw new Error('No Gemini API key. Get a free one at https://aistudio.google.com/apikey');
    const model = cfg.model || 'gemini-2.5-flash';
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7 },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    if (web) body.tools = [{ google_search: {} }];
    else if (json) body.generationConfig.responseMimeType = 'application/json';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.api_key)}`;
    const data = await fetchJson(url, { method: 'POST', timeout: timeoutMs, signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const cand = data.candidates?.[0];
    const text = (cand?.content?.parts || []).map((p) => p.text || '').join('').trim();
    if (!text) throw new Error(`Gemini API returned no text (${cand?.finishReason || data.promptFeedback?.blockReason || 'empty'})`);
    return { text, model };
  },

  async models(cfg = {}) {
    if (!cfg.api_key) throw new Error('Set the Gemini API key first.');
    const data = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(cfg.api_key)}`, { timeout: 15000 });
    return (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name).replace(/^models\//, ''));
  },
};

export const openaiCompat = {
  key: 'openai_compat',
  label: 'OpenAI-compatible API',
  kind: 'api',
  free: true, // OpenRouter ":free" models, Groq free tier
  web: false,

  info(cfg = {}) {
    const missing = [!cfg.base_url && 'base URL', !cfg.model && 'model'].filter(Boolean);
    return {
      available: !missing.length,
      model: cfg.model || '',
      detail: missing.length
        ? `Set the ${missing.join(' and ')} in Settings → AI (e.g. OpenRouter https://openrouter.ai/api/v1 with a ":free" model).`
        : `${cfg.label || 'API'}: ${cfg.base_url}${cfg.api_key ? '' : ' (no API key set)'}`,
    };
  },

  async run({ prompt, system, json, timeoutMs, signal, cfg = {} }) {
    if (!cfg.base_url || !cfg.model) throw new Error('Set the base URL and model of the OpenAI-compatible provider in Settings → AI.');
    const body = {
      model: cfg.model,
      messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }],
      temperature: 0.7,
    };
    const headers = { 'content-type': 'application/json', 'x-title': 'Agora Leads' };
    if (cfg.api_key) headers.authorization = `Bearer ${cfg.api_key}`;
    const send = (b) => fetchJson(`${trimSlash(cfg.base_url)}/chat/completions`, { method: 'POST', timeout: timeoutMs, signal, headers, body: JSON.stringify(b) });
    let data;
    try {
      data = await send(json ? { ...body, response_format: { type: 'json_object' } } : body);
    } catch (e) {
      // Not every server supports response_format; retry once without it.
      if (!json || e.status !== 400) throw e;
      data = await send(body);
    }
    const text = String(data.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('The API returned an empty answer.');
    return { text, model: data.model || cfg.model };
  },

  async models(cfg = {}) {
    if (!cfg.base_url) throw new Error('Set the base URL first.');
    const headers = cfg.api_key ? { authorization: `Bearer ${cfg.api_key}` } : {};
    const data = await fetchJson(`${trimSlash(cfg.base_url)}/models`, { timeout: 15000, headers });
    const ids = (data.data || data.models || []).map((m) => m.id || m.name).filter(Boolean);
    // Free models first (OpenRouter marks them with ":free").
    return ids.sort((a, b) => Number(b.endsWith(':free')) - Number(a.endsWith(':free')) || a.localeCompare(b));
  },
};

export const ollama = {
  key: 'ollama',
  label: 'Ollama (local)',
  kind: 'api',
  free: true,
  web: false,

  info(cfg = {}) {
    return {
      available: !!cfg.url,
      model: cfg.model || 'llama3.1',
      detail: cfg.url ? `Server: ${cfg.url} (start Ollama and pull the model)` : 'Set the Ollama URL in Settings → AI.',
    };
  },

  async run({ prompt, system, json, timeoutMs, signal, cfg = {} }) {
    const model = cfg.model || 'llama3.1';
    const body = {
      model,
      stream: false,
      messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }],
    };
    if (json) body.format = 'json';
    let data;
    try {
      data = await fetchJson(`${trimSlash(cfg.url || 'http://127.0.0.1:11434')}/api/chat`, { method: 'POST', timeout: timeoutMs, signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch (e) {
      if (/ECONNREFUSED|fetch failed/i.test(String(e.message) + String(e.cause?.code))) throw new Error('Ollama is not running. Start it, then run: ollama pull ' + model);
      throw e;
    }
    const text = String(data.message?.content || '').trim();
    if (!text) throw new Error('Ollama returned an empty answer.');
    return { text, model };
  },

  async models(cfg = {}) {
    const base = trimSlash(cfg.url || 'http://127.0.0.1:11434');
    let data;
    try {
      data = await fetchJson(`${base}/api/tags`, { timeout: 8000 });
    } catch (e) {
      if (/fetch failed|ECONNREFUSED/i.test(String(e.message) + String(e.cause?.code))) throw new Error(`Ollama is not running at ${base}. Start Ollama first.`);
      throw e;
    }
    return (data.models || []).map((m) => m.name);
  },
};
