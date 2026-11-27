// App-wide live state: outbox status (auto-send), jobs, unseen replies.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api } from './api.js';
import { useEvent } from './events.jsx';

/* ------------------------------ Outbox ------------------------------ */
const OutboxCtx = createContext(null);

export function OutboxProvider({ children }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const refreshTimer = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const s = await api.get('/outbox/status');
      setStatus(s);
      setError(null);
      return s;
    } catch (e) {
      setError(e);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh]);

  useEvent('outbox', (s) => s && typeof s === 'object' && setStatus((prev) => ({ ...(prev || {}), ...s })));
  // Message changes alter queued/drafts counts; refresh softly.
  useEvent('message', () => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(refresh, 600);
  });

  const setAutoSend = useCallback(async (on) => {
    const prev = status;
    setStatus((s) => (s ? { ...s, auto_send: on } : s));
    try {
      const s = await api.post('/outbox/toggle', { auto_send: on });
      if (s && typeof s === 'object') setStatus(s);
      toast.success(on ? 'Auto-send is ON' : 'Auto-send is OFF · manual mode');
      return s;
    } catch (e) {
      setStatus(prev);
      toast.error(e.message);
      throw e;
    }
  }, [status]);

  const value = useMemo(() => ({ status, error, refresh, setAutoSend }), [status, error, refresh, setAutoSend]);
  return <OutboxCtx.Provider value={value}>{children}</OutboxCtx.Provider>;
}
export const useOutbox = () => useContext(OutboxCtx);

/* ------------------------------ Jobs ------------------------------ */
const JobsCtx = createContext(null);
export const JOB_ACTIVE = ['queued', 'running'];

export function JobsProvider({ children }) {
  const [jobs, setJobs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const list = await api.get('/jobs?limit=30');
      setJobs(Array.isArray(list) ? list : list?.items || []);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  useEvent('job', (job) => {
    if (job?.action === 'cleared') return setJobs((list) => list.filter((j) => JOB_ACTIVE.includes(j.status)));
    if (!job?.id) return;
    if (job.action === 'deleted') return setJobs((list) => list.filter((j) => j.id !== job.id));
    setJobs((list) => {
      const i = list.findIndex((j) => j.id === job.id);
      if (i === -1) return [job, ...list].slice(0, 60);
      const next = list.slice();
      next[i] = { ...next[i], ...job };
      return next;
    });
  });

  const running = useMemo(() => jobs.filter((j) => JOB_ACTIVE.includes(j.status)), [jobs]);
  const value = useMemo(() => ({ jobs, running, loaded, error, refresh }), [jobs, running, loaded, error, refresh]);
  return <JobsCtx.Provider value={value}>{children}</JobsCtx.Provider>;
}
export const useJobs = () => useContext(JobsCtx);

/**
 * Follow one job live. Returns { job, result, done, failed }.
 * When it finishes, GET /api/jobs/:id is fetched once for `result`.
 */
export function useJob(jobId, { onDone } = {}) {
  const [job, setJob] = useState(null);
  const [result, setResult] = useState(null);
  const fetchedFor = useRef(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const fetchFull = useCallback(async (id) => {
    try {
      const full = await api.get(`/jobs/${id}`);
      setJob(full);
      if (!JOB_ACTIVE.includes(full?.status)) {
        if (fetchedFor.current !== id) {
          fetchedFor.current = id;
          setResult(full?.result ?? null);
          doneRef.current?.(full);
        }
      }
    } catch { /* job route may not exist yet */ }
  }, []);

  useEffect(() => {
    setJob(null);
    setResult(null);
    fetchedFor.current = null;
    if (jobId) fetchFull(jobId);
  }, [jobId, fetchFull]);

  useEvent('job', (j) => {
    if (!jobId || j?.id !== jobId) return;
    setJob((prev) => ({ ...(prev || {}), ...j }));
    if (!JOB_ACTIVE.includes(j.status) && fetchedFor.current !== jobId) fetchFull(jobId);
  });

  // Safety net: poll while running in case SSE is down.
  useEffect(() => {
    if (!jobId) return;
    const t = setInterval(() => {
      if (fetchedFor.current === jobId) return;
      fetchFull(jobId);
    }, 5000);
    return () => clearInterval(t);
  }, [jobId, fetchFull]);

  const done = !!job && !JOB_ACTIVE.includes(job.status);
  return { job, result, done, failed: job?.status === 'error', running: !!job && !done };
}

/* ------------------------------ Inbox (unseen replies) ------------------------------ */
const InboxCtx = createContext({ unseen: 0, markSeen: () => {} });
const SEEN_KEY = 'agora.inboxSeenAt';

export function InboxProvider({ children }) {
  const [unseen, setUnseen] = useState(0);
  const [seenAt, setSeenAt] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY) || new Date(0).toISOString();
    } catch {
      return new Date(0).toISOString();
    }
  });

  const count = useCallback(async () => {
    try {
      const r = await api.get('/inbox?page=1&limit=50');
      const items = r?.items || [];
      const t = new Date(seenAt).getTime();
      setUnseen(items.filter((a) => new Date(a.created_at).getTime() > t).length);
    } catch { /* not ready */ }
  }, [seenAt]);
  useEffect(() => {
    count();
  }, [count]);
  useEvent('reply', () => setUnseen((n) => n + 1));

  const markSeen = useCallback(() => {
    const now = new Date().toISOString();
    try {
      localStorage.setItem(SEEN_KEY, now);
    } catch { /* ignore */ }
    setSeenAt(now);
    setUnseen(0);
  }, []);
  return <InboxCtx.Provider value={{ unseen, markSeen }}>{children}</InboxCtx.Provider>;
}
export const useInbox = () => useContext(InboxCtx);
