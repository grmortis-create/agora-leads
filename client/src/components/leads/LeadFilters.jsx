import { useEffect, useRef, useState } from 'react';
import { Search, ChevronDown, SlidersHorizontal, X, Ban } from 'lucide-react';
import { STATUSES, WEBSITE_STATUSES, SOURCES } from '@shared/constants.js';
import { cn } from '@/lib/cn.js';
import { categoryLabel, fmtNum, sourceLabel } from '@/lib/format.js';
import { useDebounced } from '@/lib/hooks.js';
import { Input, Select, Popover, MenuItem, MenuLabel, MenuSeparator, ChipSelect, Field } from '@/components/ui/index.js';

const countMap = (list) => Object.fromEntries((list || []).map((x) => [x.value ?? x.key, x.count]));

/** Filter button that opens a checklist (multi-select). */
export function MultiFilter({ label, options, value = [], onChange, width = 240 }) {
  const set = new Set(value);
  const active = value.length > 0;
  const text = !active ? label : value.length === 1 ? options.find((o) => o.value === value[0])?.label || value[0] : `${label} · ${value.length}`;
  return (
    <Popover
      width={width}
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          className={cn(
            'inline-flex h-8 max-w-[220px] items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors',
            active ? 'border-accent/40 bg-accent-soft text-fg' : 'border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg',
          )}
        >
          {active && value.length === 1 && options.find((o) => o.value === value[0])?.color && (
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: options.find((o) => o.value === value[0]).color }} />
          )}
          <span className="truncate">{text}</span>
          <ChevronDown size={13} className="shrink-0 opacity-60" />
        </button>
      )}
    >
      {() => (
        <div className="max-h-80 overflow-y-auto">
          {options.map((o) => (
            <MenuItem
              key={o.value}
              color={o.color}
              checked={set.has(o.value)}
              hint={o.count != null ? fmtNum(o.count) : undefined}
              onClick={() => {
                const n = new Set(set);
                n.has(o.value) ? n.delete(o.value) : n.add(o.value);
                onChange([...n]);
              }}
            >
              {o.label}
            </MenuItem>
          ))}
          {active && (
            <>
              <MenuSeparator />
              <MenuItem icon={X} onClick={() => onChange([])}>
                Clear
              </MenuItem>
            </>
          )}
        </div>
      )}
    </Popover>
  );
}

/** Pill row: All + one per status with counts. Single-click sets one status. */
export function StatusTabs({ value = [], onChange, facets }) {
  const counts = countMap(facets?.statuses);
  const total = Object.values(counts).reduce((a, b) => a + (b || 0), 0);
  const single = value.length === 1 ? value[0] : null;
  const Item = ({ k, label, color, count }) => {
    const active = k === null ? value.length === 0 : single === k;
    return (
      <button
        type="button"
        onClick={() => onChange(k === null ? [] : [k])}
        className={cn(
          'inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors duration-150',
          active ? 'border-border-strong bg-surface text-fg shadow-[var(--shadow-card)]' : 'border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg',
        )}
      >
        {color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
        {label}
        {count != null && <span className={cn('num text-[11.5px]', active ? 'text-fg-muted' : 'text-fg-subtle')}>{fmtNum(count)}</span>}
      </button>
    );
  };
  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      <Item k={null} label="All" count={facets ? total : null} />
      {STATUSES.map((s) => (
        <Item key={s.key} k={s.key} label={s.label} color={s.color} count={facets ? counts[s.key] || 0 : null} />
      ))}
    </div>
  );
}

const HAS_OPTIONS = [
  { value: 'email', label: 'Email' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'phone', label: 'Phone' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'tiktok', label: 'TikTok' },
];
const DNC_OPTIONS = [
  { value: '', label: 'Hide do-not-contact' },
  { value: '1', label: 'Only do-not-contact' },
  { value: 'all', label: 'Show everyone' },
];

/** The toolbar: search + main filters + "More" popover. `f` is the parsed filter object, `set(patch)` writes the URL. */
export function LeadFilterBar({ f, set, facets }) {
  const [q, setQ] = useState(f.q || '');
  const dq = useDebounced(q, 300);
  const pushed = useRef(f.q || '');
  useEffect(() => {
    if ((dq || '') !== (f.q || '')) {
      pushed.current = dq || '';
      set({ q: dq });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);
  useEffect(() => {
    // URL changed from outside (dashboard link, cleared chip): sync the box.
    if ((f.q || '') !== pushed.current) {
      pushed.current = f.q || '';
      setQ(f.q || '');
    }
  }, [f.q]);

  const wsCounts = countMap(facets?.website_statuses);
  const srcCounts = countMap(facets?.sources);
  const moreCount = (f.has?.length ? 1 : 0) + (f.min_score ? 1 : 0) + (f.tag ? 1 : 0) + (f.dnc ? 1 : 0);

  const catOptions = (facets?.categories || []).map((c) => ({ value: c.value, label: `${categoryLabel(c.value)} (${fmtNum(c.count)})` }));
  if (f.category && !catOptions.some((o) => o.value === f.category)) catOptions.unshift({ value: f.category, label: categoryLabel(f.category) });
  const cityOptions = (facets?.cities || []).map((c) => ({ value: c.value, label: `${c.value} (${fmtNum(c.count)})` }));
  if (f.city && !cityOptions.some((o) => o.value === f.city)) cityOptions.unshift({ value: f.city, label: f.city });
  const tagOptions = (facets?.tags || []).map((t) => ({ value: t.value, label: `${t.value} (${fmtNum(t.count)})` }));
  if (f.tag && !tagOptions.some((o) => o.value === f.tag)) tagOptions.unshift({ value: f.tag, label: f.tag });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input size="sm" icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone, email, city…" className="w-64" />
      <MultiFilter
        label="Status"
        value={f.status}
        onChange={(v) => set({ status: v })}
        options={STATUSES.map((s) => ({ value: s.key, label: s.label, color: s.color, count: countMap(facets?.statuses)[s.key] }))}
      />
      <MultiFilter
        label="Website"
        value={f.website_status}
        onChange={(v) => set({ website_status: v })}
        options={WEBSITE_STATUSES.map((s) => ({ value: s.key, label: s.label, color: s.color, count: wsCounts[s.key] }))}
      />
      <Select
        size="sm"
        value={f.source || ''}
        onChange={(e) => set({ source: e.target.value })}
        placeholder="Any source"
        options={SOURCES.map((s) => ({ value: s.key, label: srcCounts[s.key] != null ? `${s.label} (${fmtNum(srcCounts[s.key])})` : s.label }))}
        className="w-40"
      />
      <Select size="sm" value={f.category || ''} onChange={(e) => set({ category: e.target.value })} placeholder="Any category" options={catOptions} className="w-48" />
      <Select size="sm" value={f.city || ''} onChange={(e) => set({ city: e.target.value })} placeholder="Any city" options={cityOptions} className="w-40" />
      <Popover
        width={300}
        align="start"
        trigger={({ toggle }) => (
          <button
            type="button"
            onClick={toggle}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors',
              moreCount ? 'border-accent/40 bg-accent-soft text-fg' : 'border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg',
            )}
          >
            <SlidersHorizontal size={14} />
            More{moreCount ? ` · ${moreCount}` : ''}
          </button>
        )}
      >
        {() => (
          <div className="space-y-4 p-3">
            <div>
              <MenuLabel>Has contact</MenuLabel>
              <ChipSelect size="sm" options={HAS_OPTIONS} value={f.has} onChange={(v) => set({ has: v })} className="mt-1 px-2.5" />
            </div>
            <Field label="Minimum score" right={<span className="num text-[13px] font-semibold">{f.min_score || 0}</span>}>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={f.min_score || 0}
                onChange={(e) => set({ min_score: Number(e.target.value) || '' })}
                className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
                aria-label="Minimum score"
              />
            </Field>
            <Field label="Tag">
              <Select size="sm" value={f.tag || ''} onChange={(e) => set({ tag: e.target.value })} placeholder="Any tag" options={tagOptions} />
            </Field>
            <Field label={<span className="inline-flex items-center gap-1.5"><Ban size={13} /> Do not contact</span>}>
              <Select size="sm" value={f.dnc || ''} onChange={(e) => set({ dnc: e.target.value })} options={DNC_OPTIONS} />
            </Field>
          </div>
        )}
      </Popover>
    </div>
  );
}

/** Removable chips for the active filters. */
export function ActiveFilters({ f, set, clearAll }) {
  const chips = [];
  if (f.q) chips.push({ k: 'q', label: `“${f.q}”`, clear: { q: '' } });
  for (const s of f.status) chips.push({ k: `s-${s}`, label: STATUSES.find((x) => x.key === s)?.label || s, color: STATUSES.find((x) => x.key === s)?.color, clear: { status: f.status.filter((x) => x !== s) } });
  for (const s of f.website_status)
    chips.push({ k: `w-${s}`, label: WEBSITE_STATUSES.find((x) => x.key === s)?.label || s, color: WEBSITE_STATUSES.find((x) => x.key === s)?.color, clear: { website_status: f.website_status.filter((x) => x !== s) } });
  if (f.source) chips.push({ k: 'src', label: `Source: ${sourceLabel(f.source)}`, clear: { source: '' } });
  if (f.category) chips.push({ k: 'cat', label: categoryLabel(f.category), clear: { category: '' } });
  if (f.city) chips.push({ k: 'city', label: f.city, clear: { city: '' } });
  for (const h of f.has) chips.push({ k: `h-${h}`, label: `Has ${h}`, clear: { has: f.has.filter((x) => x !== h) } });
  if (f.min_score) chips.push({ k: 'ms', label: `Score ≥ ${f.min_score}`, clear: { min_score: '' } });
  if (f.tag) chips.push({ k: 'tag', label: `#${f.tag}`, clear: { tag: '' } });
  if (f.dnc) chips.push({ k: 'dnc', label: f.dnc === '1' ? 'Only do-not-contact' : 'Including do-not-contact', clear: { dnc: '' } });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <span key={c.k} className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border bg-surface-2 pl-2 pr-1 text-xs text-fg">
          {c.color && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c.color }} />}
          <span className="max-w-[200px] truncate">{c.label}</span>
          <button type="button" onClick={() => set(c.clear)} className="grid h-4 w-4 place-items-center rounded-full text-fg-subtle hover:bg-surface-3 hover:text-fg" aria-label="Remove filter">
            <X size={11} />
          </button>
        </span>
      ))}
      <button type="button" onClick={clearAll} className="ml-1 text-xs text-fg-subtle hover:text-fg">
        Clear all
      </button>
    </div>
  );
}
