import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/**
 * useApi(path, deps) -> { data, error, loading, refetch, setData }
 * `path` may be null/false to skip. Keeps previous data while refetching (no flash).
 */
export function useApi(path, deps = [], { initial = null, keepPrevious = true } = {}) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(!!path);
  const [loaded, setLoaded] = useState(false);
  const ctrl = useRef(null);
  const pathRef = useRef(path);
  pathRef.current = path;

  const load = useCallback(async ({ silent = false } = {}) => {
    const p = pathRef.current;
    if (!p) {
      setLoading(false);
      return;
    }
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    if (!silent) setLoading(true);
    try {
      const d = await api.get(p, { signal: c.signal });
      if (c.signal.aborted) return;
      setData(d);
      setError(null);
      setLoaded(true);
    } catch (e) {
      if (e?.name === 'AbortError') return;
      setError(e);
      if (!keepPrevious) setData(initial);
      setLoaded(true);
    } finally {
      if (!c.signal.aborted) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
    return () => ctrl.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  const refetch = useCallback((opts) => load({ silent: true, ...opts }), [load]);
  return { data, error, loading, loaded, refetch, setData };
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Debounced callback; the latest fn is always used. Returns [call, flush]. */
export function useDebouncedCallback(fn, ms = 600) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef(null);
  const lastArgs = useRef(null);
  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      fnRef.current(...(lastArgs.current || []));
    }
  }, []);
  const call = useCallback(
    (...args) => {
      lastArgs.current = args;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        fnRef.current(...args);
      }, ms);
    },
    [ms],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return [call, flush];
}

export function useLocalStorage(key, initial) {
  const [v, setV] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (next) => {
      setV((prev) => {
        const val = typeof next === 'function' ? next(prev) : next;
        try {
          localStorage.setItem(key, JSON.stringify(val));
        } catch { /* quota */ }
        return val;
      });
    },
    [key],
  );
  return [v, set];
}

/** Re-render every `ms` (for "3m ago" labels and countdowns). */
export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Elapsed seconds while `running` is true. */
export function useElapsed(running) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    setS(0);
    const t = setInterval(() => setS((Date.now() - start) / 1000), 100);
    return () => clearInterval(t);
  }, [running]);
  return s;
}

export function useClickOutside(ref, handler, active = true) {
  const h = useRef(handler);
  h.current = handler;
  useEffect(() => {
    if (!active) return;
    const on = (e) => {
      if (ref.current && !ref.current.contains(e.target)) h.current(e);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [ref, active]);
}

/** Async action helper: run(fn) sets busy, toasts errors via onError. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn) => {
    setBusy(true);
    try {
      return await fn();
    } finally {
      setBusy(false);
    }
  }, []);
  return [busy, run];
}
