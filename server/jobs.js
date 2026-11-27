// Background jobs with progress + log, stored in SQLite and pushed to the UI with SSE ("job" events).
//
//   const job = startJob('finder', 'OSM: bakeries in Thessaloniki', params, async (ctx) => {
//     ctx.log('Geocoding…');            // append a log line (level: info|warn|error|ai)
//     ctx.setTotal(10); ctx.tick();     // progress
//     if (ctx.signal.aborted) return;   // cancel support (ctx.signal is an AbortSignal)
//     return { results: [...] };        // stored as job.result
//   });
//   res.json({ job_id: job.id });
import { db, nowIso, parseJson } from './db.js';
import { emit } from './events.js';

const running = new Map(); // id -> AbortController

export function rowToJob(r, { withResult = true } = {}) {
  if (!r) return null;
  const { log_json, params_json, result_json, ...rest } = r;
  const job = { ...rest, log: parseJson(log_json, []), params: parseJson(params_json, null) };
  if (withResult) job.result = parseJson(result_json, null);
  return job;
}

export const getJob = (id, opts) => rowToJob(db.prepare('SELECT * FROM jobs WHERE id=?').get(id), opts);

export function listJobs(limit = 30) {
  return db.prepare('SELECT * FROM jobs ORDER BY id DESC LIMIT ?').all(limit).map((r) => rowToJob(r, { withResult: false }));
}

export function startJob(type, title, params, fn) {
  const r = db.prepare("INSERT INTO jobs (type, title, status, params_json) VALUES (?, ?, 'running', ?)").run(type, title, JSON.stringify(params ?? null));
  const id = Number(r.lastInsertRowid);
  const ac = new AbortController();
  running.set(id, ac);

  const state = { progress: 0, total: 0, log: [] };
  let flushTimer = null;
  const flush = () => {
    flushTimer = null;
    db.prepare('UPDATE jobs SET progress=?, total=?, log_json=? WHERE id=?').run(state.progress, state.total, JSON.stringify(state.log.slice(-400)), id);
    emit('job', getJob(id, { withResult: false }));
  };
  const schedule = () => { if (!flushTimer) flushTimer = setTimeout(flush, 250); };

  const ctx = {
    id,
    signal: ac.signal,
    log(msg, level = 'info') {
      state.log.push({ t: nowIso(), level, msg: String(msg).slice(0, 4000) });
      schedule();
    },
    setTotal(n) { state.total = n; schedule(); },
    tick(n = 1) { state.progress += n; schedule(); },
    setProgress(n) { state.progress = n; schedule(); },
  };

  emit('job', getJob(id, { withResult: false }));

  Promise.resolve()
    .then(() => fn(ctx))
    .then((result) => {
      if (flushTimer) clearTimeout(flushTimer);
      const status = ac.signal.aborted ? 'cancelled' : 'done';
      db.prepare('UPDATE jobs SET status=?, progress=?, total=?, log_json=?, result_json=?, finished_at=? WHERE id=?').run(
        status, state.total ? Math.max(state.progress, state.total) : state.progress, state.total, JSON.stringify(state.log.slice(-400)), JSON.stringify(result ?? null), nowIso(), id,
      );
    })
    .catch((err) => {
      if (flushTimer) clearTimeout(flushTimer);
      state.log.push({ t: nowIso(), level: 'error', msg: String(err?.message || err) });
      db.prepare("UPDATE jobs SET status=?, log_json=?, error=?, finished_at=? WHERE id=?").run(
        ac.signal.aborted ? 'cancelled' : 'error', JSON.stringify(state.log.slice(-400)), String(err?.message || err), nowIso(), id,
      );
      console.error(`[job ${id}] ${type}:`, err);
    })
    .finally(() => {
      running.delete(id);
      emit('job', getJob(id, { withResult: false }));
    });

  return { id };
}

export function cancelJob(id) {
  const ac = running.get(Number(id));
  if (!ac) return false;
  ac.abort();
  return true;
}

// Run async tasks with a concurrency limit; stops when the signal aborts.
export async function pool(items, limit, worker, signal) {
  const results = new Array(items.length);
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      if (signal?.aborted) return;
      const idx = i++;
      try { results[idx] = await worker(items[idx], idx); } catch (e) { results[idx] = { error: String(e?.message || e) }; }
    }
  });
  await Promise.all(runners);
  return results;
}
