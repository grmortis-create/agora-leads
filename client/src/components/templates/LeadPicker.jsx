// Search-and-pick a lead (GET /api/leads?q=&limit=8). Used by Templates preview and Quotes.
import { useEffect, useRef, useState } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { api, qs } from '@/lib/api.js';
import { useDebounced, useClickOutside } from '@/lib/hooks.js';
import { categoryLabel, statusOf } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { Input } from '@/components/ui/Input.jsx';
import { Avatar } from '@/components/ui/Misc.jsx';

export function LeadPicker({ value, onChange, placeholder = 'Search a lead by name…', className }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 200);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const box = useRef(null);
  useClickOutside(box, () => setOpen(false), open);

  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    setLoading(true);
    api
      .get(`/leads${qs({ q: dq.trim(), limit: 8, sort: dq.trim() ? undefined : '-updated_at' })}`, { signal: c.signal })
      .then((r) => {
        setItems(r?.items || []);
        setError(null);
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') {
          setItems([]);
          setError(e);
        }
      })
      .finally(() => !c.signal.aborted && setLoading(false));
    return () => c.abort();
  }, [dq, open]);

  if (value) {
    return (
      <div className={cn('flex h-9 items-center gap-2.5 rounded-lg border border-border bg-surface-2 pl-1.5 pr-1', className)}>
        <Avatar name={value.name} size={24} className="rounded-md" />
        <div className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium text-fg">{value.name}</span>
          <span className="ml-2 text-xs text-fg-subtle">{[categoryLabel(value.category), value.city].filter((x) => x && x !== '—').join(' · ')}</span>
        </div>
        <button type="button" onClick={() => onChange(null)} className="rounded-md p-1 text-fg-subtle hover:bg-surface-3 hover:text-fg" aria-label="Clear lead">
          <X size={15} />
        </button>
      </div>
    );
  }

  return (
    <div ref={box} className={cn('relative', className)}>
      <Input
        icon={Search}
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        suffix={loading ? <Loader2 size={14} className="animate-spin" /> : null}
      />
      {open && (
        <div className="animate-pop-in absolute left-0 right-0 top-full z-30 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-border bg-elevated p-1 shadow-[var(--shadow-pop)]">
          {error ? (
            <div className="px-3 py-3 text-xs text-danger">{error.message}</div>
          ) : items.length === 0 ? (
            <div className="px-3 py-3 text-xs text-fg-subtle">{loading ? 'Searching…' : 'No leads found.'}</div>
          ) : (
            items.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  onChange(l);
                  setOpen(false);
                  setQ('');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-3"
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: statusOf(l.status).color }} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{l.name}</span>
                <span className="truncate text-[11.5px] text-fg-subtle">{[categoryLabel(l.category), l.city].filter((x) => x && x !== '—').join(' · ')}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default LeadPicker;
