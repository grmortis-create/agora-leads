// Claude Code CLI in headless mode. Prompt on stdin, JSON result on stdout.
import path from 'node:path';
import { findExecutable, runProcess, childEnv, HOME, tail } from './util.js';

const TEXT_SYSTEM = 'You are a careful assistant. Follow the instructions exactly. Do not use tools.';

export function claudePath(cfg = {}) {
  return findExecutable([cfg.path, path.join(HOME, '.local', 'bin', 'claude.exe'), path.join(HOME, '.local', 'bin', 'claude')], ['claude']);
}

export default {
  key: 'claude',
  label: 'Claude Code CLI',
  kind: 'cli',
  free: false,
  web: true,

  info(cfg = {}) {
    const p = claudePath(cfg);
    return {
      available: !!p,
      model: cfg.model || 'sonnet',
      detail: p ? `CLI: ${p}` : 'Claude Code not found. Install it (https://claude.com/claude-code) or set its path in Settings → AI.',
    };
  },

  async run({ prompt, system, web, timeoutMs, signal, onLog, cfg = {} }) {
    const bin = claudePath(cfg);
    if (!bin) throw new Error('Claude Code CLI not found. Install it or set the path in Settings → AI → Claude.');
    const model = cfg.model || 'sonnet';
    const args = ['-p', '--output-format', 'json', '--no-session-persistence', '--strict-mcp-config', '--disable-slash-commands', '--model', model];
    if (web) {
      // Read-only web research: only the search and fetch tools, never ask (anything else is denied).
      args.push('--tools', 'WebSearch,WebFetch', '--allowedTools', 'WebSearch', 'WebFetch', '--permission-mode', 'dontAsk');
      if (system) args.push('--append-system-prompt', system);
    } else {
      args.push('--tools', '', '--system-prompt', system || TEXT_SYSTEM);
    }
    onLog?.(`claude: model ${model}${web ? ', web search on' : ''}`);
    const r = await runProcess(bin, args, { input: prompt, env: childEnv(), timeoutMs, signal });
    let data = null;
    try { data = JSON.parse(r.stdout.trim()); } catch {
      // Some versions print several JSON lines; take the last result line.
      const line = r.stdout.trim().split(/\r?\n/).reverse().find((l) => l.includes('"result"'));
      try { data = line ? JSON.parse(line) : null; } catch { data = null; }
    }
    if (!data) throw new Error(`Claude Code returned no JSON (exit ${r.code}). ${tail(r.stderr || r.stdout)}`);
    if (data.is_error || data.subtype?.startsWith?.('error')) {
      const msg = String(data.result || data.error || data.subtype || 'unknown error');
      if (/log ?in|auth|credential/i.test(msg)) throw new Error(`Claude Code is not logged in: run "claude" once in a terminal. (${msg.slice(0, 200)})`);
      throw new Error(`Claude Code error: ${msg.slice(0, 400)}`);
    }
    if (data.total_cost_usd) onLog?.(`claude: ${(data.duration_ms / 1000 || 0).toFixed(1)} s, cost $${Number(data.total_cost_usd).toFixed(4)}`);
    return { text: String(data.result ?? ''), model };
  },

  async models(cfg = {}) {
    return [cfg.model || 'sonnet', 'sonnet', 'opus', 'haiku'].filter((v, i, a) => a.indexOf(v) === i);
  },
};
