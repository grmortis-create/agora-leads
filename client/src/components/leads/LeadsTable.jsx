import { ArrowDown, ArrowUp, ChevronsUpDown, Ban, CalendarClock } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { categoryLabel, fmtDateShort, timeAgo, toDate } from '@/lib/format.js';
import { useNow } from '@/lib/hooks.js';
import { Checkbox, Avatar, WebsiteBadge, StatusPill, ScoreBar, Skeleton, Badge } from '@/components/ui/index.js';
import { ContactIcons } from './ContactIcons.jsx';

/** Sortable column header. `asc`/`desc` are API sort values; missing = not sortable that way. */
function SortTh({ label, sort, desc, asc, onSort, className, align = 'left' }) {
  const isDesc = desc && sort === desc;
  const isAsc = asc && sort === asc;
  const active = isDesc || isAsc;
  const next = () => {
    if (isDesc && asc) return asc;
    if (isAsc && desc) return desc;
    return desc || asc;
  };
  const Icon = isDesc ? ArrowDown : isAsc ? ArrowUp : ChevronsUpDown;
  return (
    <th className={cn('border-b border-border px-3 py-2.5 font-medium', className)}>
      <button
        type="button"
        onClick={() => onSort(next())}
        className={cn('inline-flex items-center gap-1 uppercase tracking-wide transition-colors hover:text-fg', active && 'text-fg', align === 'right' && 'flex-row-reverse')}
      >
        {label}
        <Icon size={12} className={cn(!active && 'opacity-40')} />
      </button>
    </th>
  );
}

function FollowUp({ at, now }) {
  const d = toDate(at);
  if (!d) return <span className="text-fg-subtle">—</span>;
  const diffDays = (d.getTime() - now) / 86400000;
  const cls = diffDays < 0 ? 'text-red-600 dark:text-red-400' : diffDays < 2 ? 'text-amber-600 dark:text-amber-400' : 'text-fg-muted';
  return (
    <span className={cn('inline-flex items-center gap-1.5', cls)} title={d.toLocaleString('en-GB')}>
      <CalendarClock size={13} className="shrink-0 opacity-70" />
      {diffDays < 0 ? `overdue ${timeAgo(d, now).replace(' ago', '')}` : fmtDateShort(d)}
    </span>
  );
}

export function LeadsTable({ items, firstLoad, refetching, selected, onToggle, onToggleAll, sort, onSort, onOpen, className }) {
  const now = useNow(60000);
  const ids = items.map((l) => l.id);
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  const some = ids.some((id) => selected.has(id));

  return (
    <div className={cn('overflow-auto', className)}>
      <table className={cn('w-full min-w-[1080px] border-separate border-spacing-0 text-[13px] transition-opacity duration-200', refetching && 'opacity-60')}>
        <thead className="sticky top-0 z-10 bg-surface">
          <tr className="text-left text-[11.5px] font-medium uppercase tracking-wide text-fg-subtle">
            <th className="w-10 border-b border-border py-2.5 pl-5 pr-2">
              <Checkbox checked={all} indeterminate={!all && some} onChange={() => onToggleAll(ids, !all)} disabled={!ids.length} />
            </th>
            <SortTh label="Lead" asc="name" sort={sort} onSort={onSort} />
            <th className="border-b border-border px-3 py-2.5 font-medium">City</th>
            <th className="border-b border-border px-3 py-2.5 font-medium">Contacts</th>
            <th className="border-b border-border px-3 py-2.5 font-medium">Website</th>
            <SortTh label="Score" desc="-score" asc="score" sort={sort} onSort={onSort} />
            <th className="border-b border-border px-3 py-2.5 font-medium">Status</th>
            <SortTh label="Last contact" desc="-last_contact_at" sort={sort} onSort={onSort} />
            <th className="border-b border-border py-2.5 pl-3 pr-5 font-medium">Follow-up</th>
          </tr>
        </thead>
        <tbody>
          {firstLoad
            ? Array.from({ length: 10 }).map((_, i) => (
                <tr key={i}>
                  <td className="h-11 border-b border-border pl-5 pr-2">
                    <Skeleton className="h-4 w-4" />
                  </td>
                  <td className="border-b border-border px-3">
                    <div className="flex items-center gap-2.5">
                      <Skeleton className="h-7 w-7 rounded-lg" />
                      <div className="space-y-1.5">
                        <Skeleton className="h-3" style={{ width: 120 + ((i * 37) % 90) }} />
                        <Skeleton className="h-2.5 w-20" />
                      </div>
                    </div>
                  </td>
                  {Array.from({ length: 7 }).map((__, j) => (
                    <td key={j} className="border-b border-border px-3">
                      <Skeleton className="h-3" style={{ width: 40 + ((i + j * 13) % 40) }} />
                    </td>
                  ))}
                </tr>
              ))
            : items.map((l) => {
                const on = selected.has(l.id);
                return (
                  <tr
                    key={l.id}
                    onClick={() => onOpen(l.id)}
                    className={cn('group cursor-pointer transition-colors duration-100', on ? 'bg-accent-soft/70 hover:bg-accent-soft' : 'hover:bg-surface-2/60')}
                  >
                    <td className="h-11 border-b border-border py-2 pl-5 pr-2">
                      <Checkbox checked={on} onChange={() => onToggle(l.id)} />
                    </td>
                    <td className="max-w-[320px] border-b border-border px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={l.name} size={28} />
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-medium text-fg" title={l.name}>
                              {l.name}
                            </span>
                            {l.do_not_contact ? (
                              <Badge tone="danger" size="sm" icon={Ban} title="Do not contact">
                                DNC
                              </Badge>
                            ) : null}
                          </div>
                          <div className="truncate text-xs text-fg-subtle" title={categoryLabel(l.category)}>
                            {categoryLabel(l.category)}
                            {l.contact_person ? ` · ${l.contact_person}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[160px] border-b border-border px-3 py-2">
                      <div className="truncate text-fg-muted" title={[l.area, l.city].filter(Boolean).join(', ')}>
                        {l.city || '—'}
                      </div>
                      {l.area && <div className="truncate text-xs text-fg-subtle">{l.area}</div>}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      <ContactIcons item={l} />
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      <WebsiteBadge status={l.website_status || 'unknown'} size="sm" />
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      <ScoreBar value={l.score} />
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      <StatusPill status={l.status} size="sm" />
                    </td>
                    <td className="num whitespace-nowrap border-b border-border px-3 py-2 text-fg-muted" title={l.last_contact_at ? toDate(l.last_contact_at)?.toLocaleString('en-GB') : undefined}>
                      {l.last_contact_at ? timeAgo(l.last_contact_at, now) : <span className="text-fg-subtle">never</span>}
                    </td>
                    <td className="num whitespace-nowrap border-b border-border py-2 pl-3 pr-5">
                      <FollowUp at={l.next_action_at} now={now} />
                    </td>
                  </tr>
                );
              })}
        </tbody>
      </table>
    </div>
  );
}

export default LeadsTable;
