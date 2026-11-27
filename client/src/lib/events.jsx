// One SSE connection for the whole app. Components subscribe by event type:
//   useEvent('job', (data) => ...)
// Local mutations can be broadcast with publish(type, data) so lists refresh
// even if the server event arrives late (or not at all).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const EVENT_TYPES = ['job', 'lead', 'leads', 'message', 'reply', 'outbox', 'toast'];
const EventsCtx = createContext(null);

export function EventsProvider({ children }) {
  const subs = useRef(new Map()); // type -> Set<fn>
  const [connected, setConnected] = useState(false);

  const dispatch = useCallback((type, data) => {
    const set = subs.current.get(type);
    if (set) for (const fn of [...set]) {
      try {
        fn(data);
      } catch (e) {
        console.error(`[events] ${type} handler failed`, e);
      }
    }
    const any = subs.current.get('*');
    if (any) for (const fn of [...any]) fn(type, data);
  }, []);

  useEffect(() => {
    let es = null;
    let retry = 1000;
    let timer = null;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      es = new EventSource('/api/events');
      es.onopen = () => {
        retry = 1000;
        setConnected(true);
      };
      es.onerror = () => {
        setConnected(false);
        // The browser retries by itself while CONNECTING; when CLOSED we reconnect with backoff.
        if (es.readyState === EventSource.CLOSED) {
          es.close();
          clearTimeout(timer);
          timer = setTimeout(connect, retry);
          retry = Math.min(retry * 2, 15000);
        }
      };
      for (const type of EVENT_TYPES) {
        es.addEventListener(type, (ev) => {
          let data = null;
          try {
            data = ev.data ? JSON.parse(ev.data) : null;
          } catch {
            data = ev.data;
          }
          dispatch(type, data);
        });
      }
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      es?.close();
    };
  }, [dispatch]);

  const subscribe = useCallback((type, fn) => {
    if (!subs.current.has(type)) subs.current.set(type, new Set());
    subs.current.get(type).add(fn);
    return () => subs.current.get(type)?.delete(fn);
  }, []);

  const value = useMemo(() => ({ subscribe, publish: dispatch, connected }), [subscribe, dispatch, connected]);
  return <EventsCtx.Provider value={value}>{children}</EventsCtx.Provider>;
}

export function useEvents() {
  const ctx = useContext(EventsCtx);
  if (!ctx) throw new Error('useEvents outside EventsProvider');
  return ctx;
}

/** Subscribe to one or more event types. The latest handler is always used. */
export function useEvent(types, handler) {
  const { subscribe } = useEvents();
  const h = useRef(handler);
  h.current = handler;
  const key = Array.isArray(types) ? types.join('|') : types;
  useEffect(() => {
    const list = key.split('|');
    const offs = list.map((t) => subscribe(t, (d, d2) => h.current(d, t, d2)));
    return () => offs.forEach((off) => off());
  }, [key, subscribe]);
}

/**
 * Call `fn` (debounced) whenever leads change: `lead` / `leads` events.
 * Handy for list pages: useLeadsChanged(refetch)
 */
export function useLeadsChanged(fn, ms = 400) {
  const t = useRef(null);
  const f = useRef(fn);
  f.current = fn;
  useEvent(['lead', 'leads'], () => {
    clearTimeout(t.current);
    t.current = setTimeout(() => f.current(), ms);
  });
  useEffect(() => () => clearTimeout(t.current), []);
}
