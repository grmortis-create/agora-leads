// opencode CLI (e.g. DeepSeek through the user's riverai provider).
// Safety: read-only "plan" agent AND an inline config that denies edit / bash / webfetch, cwd = empty sandbox.
// So text from a web page inside a prompt can never edit files or run commands.
import fs from 'node:fs';
import path from 'node:path';
import { findExecutable, runProcess, childEnv, APPDATA, sandboxDir, tail, stripAnsi, joinPrompt } from './util.js';

let chain = Promise.resolve();
const oneAtATime = (fn) => {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
};

const BIN = path.join(APPDATA, 'npm', 'node_modules', 'opencode-ai', 'bin', 'opencode.exe');
const DEFAULT_MODEL = 'riverai/deepseek-ai/DeepSeek-V4.1-Flash';
const SAFE_CONFIG = JSON.stringify({
  permission: { edit: 'deny', bash: 'deny', webfetch: 'deny', external_directory: 'deny', doom_loop: 'deny' },
});
const MAX_ARG = 24000; // Windows command line limit is 32767 chars

export const opencodePath = (cfg = {}) => findExecutable([cfg.path, BIN], ['opencode']);

// --format json prints one JSON event per line; collect the text parts.
function parseEvents(stdout) {
  const texts = [];
  const errors = [];
  for (const line of stdout.split(/\r?\n/)) {
    const l = line.trim();
    if (!l.startsWith('{')) continue;
    let ev;
    try { ev = JSON.parse(l); } catch { continue; }
    if (ev.type === 'text' && ev.part?.text) texts.push(ev.part.text);
    if (ev.type === 'error' || ev.error) {
      const e = ev.error || ev.part?.error || ev;
      errors.push(String(e?.data?.message || e?.message || e?.name || JSON.stringify(e)).slice(0, 300));
    }
  }
  return { text: texts.join('\n').trim(), errors };
}

export default {
  key: 'opencode',
  label: 'opencode CLI',
  kind: 'cli',
  free: true,
  web: false,

  info(cfg = {}) {
    const p = opencodePath(cfg);
    return {
      available: !!p,
      model: cfg.model || DEFAULT_MODEL,
      detail: p ? `CLI: ${p}` : 'opencode not found. Install: npm i -g opencode-ai, then configure a provider (opencode auth login).',
    };
  },

  async run({ prompt, system, timeoutMs, signal, onLog, cfg = {} }) {
    const bin = opencodePath(cfg);
    if (!bin) throw new Error('opencode CLI not found. Install it with: npm i -g opencode-ai');
    const model = cfg.model || DEFAULT_MODEL;
    let message = joinPrompt(system, prompt);
    const args = ['run', '-m', model, '--agent', 'plan', '--format', 'json'];
    let tmp = null;
    if (message.length > MAX_ARG) {
      // Too long for the command line: attach it as a file in the sandbox.
      tmp = path.join(sandboxDir(), `prompt-${process.pid}-${Date.now()}.md`);
      fs.writeFileSync(tmp, message, 'utf8');
      args.push('-f', tmp);
      message = 'Follow the instructions in the attached file and answer.';
    }
    args.push('--', message);
    onLog?.(`opencode: model ${model}`);
    try {
      // opencode keeps its own SQLite database: two runs at the same time fail with "database is locked".
      const r = await oneAtATime(() => runProcess(bin, args, { env: childEnv({ OPENCODE_CONFIG_CONTENT: SAFE_CONFIG }), timeoutMs, signal }));
      const { text, errors } = parseEvents(r.stdout);
      if (text) return { text, model };
      if (errors.length) throw new Error(`opencode error: ${errors.join('; ')}`);
      const plain = stripAnsi(r.stdout).trim();
      if (r.code === 0 && plain && !plain.startsWith('{')) return { text: plain, model };
      throw new Error(`opencode returned no text (exit ${r.code}). ${tail(r.stderr || r.stdout) || 'Check the model name in Settings → AI.'}`);
    } finally {
      if (tmp) fs.rm(tmp, { force: true }, () => {});
    }
  },

  async models(cfg = {}) {
    const bin = opencodePath(cfg);
    if (!bin) return [cfg.model || DEFAULT_MODEL];
    try {
      const r = await runProcess(bin, ['models'], { env: childEnv({ OPENCODE_CONFIG_CONTENT: SAFE_CONFIG }), timeoutMs: 30000 });
      const list = stripAnsi(r.stdout).split(/\r?\n/).map((s) => s.trim()).filter((s) => /^[\w.-]+\/\S+$/.test(s));
      return [cfg.model || DEFAULT_MODEL, ...list].filter((v, i, a) => a.indexOf(v) === i);
    } catch {
      return [cfg.model || DEFAULT_MODEL];
    }
  },
};
