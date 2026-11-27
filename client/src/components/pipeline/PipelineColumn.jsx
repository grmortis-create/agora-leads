import { useEffect, useState } from 'react';
import { Clock, User, Inbox } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { categoryLabel, fmtEur, timeAgo, leadPlace } from '@/lib/format.js';
import { leadChannels } from '@/lib/links.js';
import { ChannelIcon, scoreColor } from '@/components/ui/index.js';

export function PipelineCard({ lead, now, onOpen, onDragStart, onDragEnd, isDragging }) {
  const channels = leadChannels(lead).filter((c) => c !== 'viber');
  const score = Math.round(Number(lead.score) || 0);
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(lead.id));
        onDragStart(lead.id);
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(lead.id)}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(lead.id)}
      role="button"
      tabIndex={0}
      className={cn(
        'group cursor-grab rounded-lg border border-border bg-surface p-3 shadow-[var(--shadow-card)] transition-[border-color,opacity,transform] duration-150 hover:border-border-strong active:cursor-grabbing',
        isDragging && 'opacity-40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-medium leading-snug text-fg" title={lead.name}>
            {lead.name}
          </div>
          <div className="mt-0.5 truncate text-[11.5px] text-fg-subtle">
            {[categoryLabel(lead.category), leadPlace(lead)].filter(Boolean).join(' · ')}
          </div>
        </div>
        <span
          className="num grid h-6 min-w-7 shrink-0 place-items-center rounded-md px-1 text-[11px] font-semibold text-fg"
          style={{ backgroundColor: `color-mix(in srgb, ${scoreColor(score)} 16%, transparent)` }}
          title={`Opportunity score ${score}/100`}
        >
          {score}
        </span>
      </div>

      {(lead.contact_person || lead.deal_value > 0) && (
        <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
          {lead.contact_person ? (
            <span className="flex min-w-0 items-center gap-1 text-fg-muted">
              <User size={12} className="shrink-0 text-fg-subtle" />
              <span className="truncate">{lead.contact_person}</span>
            </span>
          ) : (
            <span />
          )}
          {lead.deal_value > 0 && <span className="num shrink-0 font-semibold text-fg">{fmtEur(lead.deal_value)}</span>}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-2">
        <div className="flex items-center gap-1.5 text-fg-subtle">
          {channels.length ? channels.slice(0, 5).map((c) => <ChannelIcon key={c} channel={c} size={13} />) : <span className="text-[11px]">No contact yet</span>}
        </div>
        <span className="flex items-center gap-1 text-[11px] text-fg-subtle" title="Last contact">
          <Clock size={11} />
          {lead.last_contact_at ? timeAgo(lead.last_contact_at, now) : 'never'}
        </span>
      </div>
    </div>
  );
}

const PAGE = 60;

export function PipelineColumn({ status, leads, value, valueLabel, now, dragId, onOpen, onDragStart, onDragEnd, onDrop }) {
  const [over, setOver] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const visible = leads.slice(0, shown);
  useEffect(() => {
    if (!dragId) setOver(0);
  }, [dragId]);
  return (
    <section
      onDragEnter={(e) => {
        e.preventDefault();
        setOver((n) => n + 1);
      }}
      onDragLeave={() => setOver((n) => Math.max(0, n - 1))}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(0);
        const id = Number(e.dataTransfer.getData('text/plain'));
        if (id) onDrop(id);
      }}
      aria-label={`${status.label} column`}
      className={cn(
        'flex w-[272px] shrink-0 flex-col rounded-xl border bg-surface/50 transition-[border-color,background-color,box-shadow] duration-150',
        over > 0 && dragId ? 'border-transparent bg-surface-2' : 'border-border',
      )}
      style={over > 0 && dragId ? { boxShadow: `0 0 0 2px ${status.color} inset`, backgroundColor: `color-mix(in srgb, ${status.color} 7%, var(--surface))` } : undefined}
    >
      <header className="relative px-3 pb-2.5 pt-3">
        <span className="absolute inset-x-3 top-0 h-[2px] rounded-b-full" style={{ backgroundColor: status.color }} />
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
            <h2 className="truncate text-[13px] font-semibold text-fg" title={status.hint}>
              {status.label}
            </h2>
            <span className="num rounded-md bg-surface-3 px-1.5 text-[11px] font-medium text-fg-muted">{leads.length}</span>
          </div>
          {value > 0 && <span className="num text-[12px] font-medium text-fg-muted">{valueLabel}</span>}
        </div>
        <p className="mt-0.5 truncate text-[11px] text-fg-subtle">{status.hint}</p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {visible.map((l) => (
          <PipelineCard key={l.id} lead={l} now={now} onOpen={onOpen} onDragStart={onDragStart} onDragEnd={onDragEnd} isDragging={dragId === l.id} />
        ))}
        {leads.length > shown && (
          <button onClick={() => setShown((n) => n + PAGE)} className="rounded-lg border border-dashed border-border py-2 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg">
            Show {Math.min(PAGE, leads.length - shown)} more
          </button>
        )}
        {leads.length === 0 && (
          <div
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed py-8 text-center text-[11.5px] text-fg-subtle',
              over > 0 && dragId ? 'border-transparent' : 'border-border',
            )}
          >
            <Inbox size={16} className="opacity-60" />
            {dragId ? 'Drop here' : 'No leads'}
          </div>
        )}
      </div>
    </section>
  );
}
