// Gemini CLI (free with a Google login). Runs the npm bundle with this Node, prompt on stdin.
// Always in read-only "plan" approval mode: built-in google_web_search / web_fetch are read-only tools,
// file edits and shell commands are refused. Never yolo.
import path from 'node:path';
import { exists, runProcess, childEnv, APPDATA, HOME, tail, stripAnsi } from './util.js';

const ENTRY = path.join(APPDATA, 'npm', 'node_modules', '@google', 'gemini-cli', 'bundle', 'gemini.js');
const LOGIN_HINT = 'Run `gemini` once in a terminal and choose Login with Google (free tier).';

function entryPath(cfg = {}) {
  const p = cfg.path;
  if (p && exists(p)) return p;
  return exists(ENTRY) ? ENTRY : null;
}

const loggedIn = () =>
  exists(path.join(HOME, '.gemini', 'oauth_creds.json')) || !!process.env.GEMINI_API_KEY || !!process.env.GOOGLE_API_KEY ||
  !!process.env.GOOGLE_GENAI_USE_VERTEXAI || !!process.env.GOOGLE_GENAI_USE_GCA;

// A .js entry runs with this Node; an .exe/.cmd override path runs directly (.cmd needs a shell, so it is not supported).
function command(entry) {
  return /\.(c|m)?js$/i.test(entry) ? [process.execPath, [entry]] : [entry, []];
}

export default {
  key: 'gemini_cli',
  label: 'Gemini CLI',
  kind: 'cli',
  free: true,
  web: true,

  info(cfg = {}) {
    const p = entryPath(cfg);
    if (!p) return { available: false, ready: false, model: cfg.model || 'auto', detail: 'Gemini CLI not found. Install: npm i -g @google/gemini-cli, then ' + LOGIN_HINT };
    const ok = loggedIn();
    return { available: true, ready: ok, model: cfg.model || 'auto', detail: ok ? `CLI: ${p}` : `Installed but not logged in. ${LOGIN_HINT}` };
  },

  async run({ prompt, system, web, timeoutMs, signal, onLog, cfg = {} }) {
    const entry = entryPath(cfg);
    if (!entry) throw new Error('Gemini CLI not found. Install it with: npm i -g @google/gemini-cli');
    if (!loggedIn()) throw new Error(`Gemini CLI is not logged in. ${LOGIN_HINT}`);
    const [cmd, pre] = command(entry);
    const rule = web
      ? 'You may use only the read-only web search and web fetch tools. Never write files or run commands.'
      : 'Do not use any tools. Answer directly.';
    const input = [system, rule, prompt].filter(Boolean).join('\n\n---\n\n');
    const args = [...pre, '-p', 'Follow the instructions above and answer.', '-o', 'json', '--skip-trust', '--approval-mode', 'plan'];
    if (cfg.model) args.push('-m', cfg.model);
    onLog?.(`gemini: ${cfg.model || 'default model'}${web ? ', google search on (read-only plan mode)' : ''}`);
    const r = await runProcess(cmd, args, { input, env: childEnv(), timeoutMs, signal });
    const out = stripAnsi(r.stdout).trim();
    let data = null;
    try { data = JSON.parse(out.slice(out.indexOf('{'))); } catch { data = null; }
    if (data?.error) {
      const msg = String(data.error.message || data.error);
      if (/auth/i.test(msg)) throw new Error(`Gemini CLI is not logged in. ${LOGIN_HINT}`);
      if (/quota|429|exhausted/i.test(msg)) throw new Error(`Gemini free quota reached, try later or use another provider. (${msg.slice(0, 200)})`);
      throw new Error(`Gemini CLI error: ${msg.slice(0, 400)}`);
    }
    if (data && typeof data.response === 'string') return { text: data.response, model: cfg.model || 'gemini' };
    if (r.code === 0 && out) return { text: out, model: cfg.model || 'gemini' };
    throw new Error(`Gemini CLI failed (exit ${r.code}). ${tail(r.stderr || r.stdout)}`);
  },

  async models(cfg = {}) {
    return [cfg.model || 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash'].filter((v, i, a) => v && a.indexOf(v) === i);
  },
};
