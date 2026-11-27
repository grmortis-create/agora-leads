// Helpers shared by the AI providers: run a CLI safely, find executables, pull JSON out of model text.
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA_DIR } from '../../db.js';

// Every CLI runs in an empty folder so a prompt can never touch the project files.
export function sandboxDir() {
  const dir = path.join(DATA_DIR, 'ai-sandbox');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export const exists = (p) => {
  try { return !!p && fs.statSync(p).isFile(); } catch { return false; }
};

// First existing file among `candidates`, else a match for `names` in PATH.
export function findExecutable(candidates = [], names = []) {
  for (const c of candidates) if (exists(c)) return c;
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe', ''] : [''];
  for (const d of dirs) {
    for (const n of names) {
      for (const e of exts) {
        const p = path.join(d, n + e);
        if (exists(p)) return p;
      }
    }
  }
  return null;
}

export const APPDATA = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
export const HOME = os.homedir();

// A clean environment for child CLIs: no nested Claude session markers.
export function childEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT']) delete env[k];
  env.NO_COLOR = '1';
  env.FORCE_COLOR = '0';
  return env;
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    // Only the process tree we started (by pid).
    execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
  } else {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
}

// Spawn without a shell. Resolves { code, stdout, stderr, ms }; rejects on timeout/abort/spawn error.
export function runProcess(cmd, args, { input, cwd = sandboxDir(), env = childEnv(), timeoutMs = 120000, signal, onStderr } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('Cancelled'));
    const t0 = Date.now();
    let child;
    try {
      child = spawn(cmd, args, { cwd, env, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      return reject(new Error(`Cannot start ${path.basename(cmd)}: ${e.message}`));
    }
    const out = [];
    const err = [];
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      fn(v);
    };
    const timer = setTimeout(() => {
      killTree(child);
      finish(reject, new Error(`${path.basename(cmd)} timed out after ${Math.round(timeoutMs / 1000)} s`));
    }, timeoutMs);
    const onAbort = () => {
      killTree(child);
      finish(reject, new Error('Cancelled'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => {
      err.push(d);
      if (onStderr) for (const line of d.toString('utf8').split(/\r?\n/)) if (line.trim()) onStderr(line.trim());
    });
    child.on('error', (e) => finish(reject, new Error(`Cannot start ${path.basename(cmd)}: ${e.code || e.message}`)));
    child.on('close', (code) => finish(resolve, {
      code,
      stdout: Buffer.concat(out).toString('utf8'),
      stderr: Buffer.concat(err).toString('utf8'),
      ms: Date.now() - t0,
    }));
    child.stdin.on('error', () => {}); // child may exit before reading stdin
    if (input != null) child.stdin.end(input, 'utf8');
    else child.stdin.end();
  });
}

export const stripAnsi = (s) => String(s || '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');

// Last meaningful lines of stderr, for error messages.
export const tail = (s, n = 400) => stripAnsi(s).trim().slice(-n);

// Find the first JSON object or array in model output (code fences, prose around it, trailing commas).
export function extractJson(text) {
  if (text == null) return undefined;
  if (typeof text === 'object') return text;
  const s = String(text);
  const tryParse = (t) => {
    try { return JSON.parse(t); } catch { /* next */ }
    try { return JSON.parse(t.replace(/,\s*([}\]])/g, '$1')); } catch { return undefined; }
  };
  const whole = tryParse(s.trim());
  if (whole !== undefined && typeof whole === 'object') return whole;
  const fences = [...s.matchAll(/```(?:json|JSON)?\s*([\s\S]*?)```/g)].map((m) => m[1].trim());
  for (const f of fences) {
    const v = tryParse(f);
    if (v !== undefined && typeof v === 'object') return v;
  }
  // Scan for balanced {...} or [...] blocks, respecting strings.
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch !== '{' && ch !== '[') continue;
    const end = matchBracket(s, i);
    if (end < 0) continue;
    const v = tryParse(s.slice(i, end + 1));
    if (v !== undefined && typeof v === 'object') return v;
  }
  return undefined;
}

function matchBracket(s, start) {
  const stack = [];
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      if (stack.pop() !== c) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}

// System + prompt as one text, for providers without a separate system channel.
export const joinPrompt = (system, prompt) => (system ? `${system.trim()}\n\n---\n\n${prompt}` : prompt);
