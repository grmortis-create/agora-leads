import { useEffect, useRef, useState } from 'react';
import { Handshake, X, Check, Loader2, CalendarClock, StickyNote } from 'lucide-react';
import { useDebouncedCallback } from '@/lib/hooks.js';
import { fmtEur, toDateInput, fromDateInput, toDate, timeAgo } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { inputBase } from '@/components/ui/Input.jsx';
import { Section } from './Section.jsx';

function NumberField({ label, value, onSave, suffix }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  const commit = () => {
    const n = v === '' || v == null ? null : Number(String(v).replace(',', '.'));
    if (n !== null && Number.isNaN(n)) return setV(value ?? '');
    if ((n ?? null) === (value ?? null)) return;
    onSave(n).catch(() => setV(value ?? ''));
  };
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[12px] text-fg-subtle">{label}</span>
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-fg-subtle">€</span>
        <input
          inputMode="decimal"
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          placeholder="0"
          className={cn(inputBase, 'num h-8 pl-6 pr-10 text-[13px]')}
        />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11.5px] text-fg-subtle">{suffix}</span>}
      </div>
    </label>
  );
}

function TagsEditor({ tags = [], onChange }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim().replace(/^#/, '').replace(/,$/, '');
    setDraft('');
    if (!t || tags.includes(t)) return;
    onChange([...tags, t]);
  };
  return (
    <div className={cn(inputBase, 'flex min-h-8 flex-wrap items-center gap-1 px-1.5 py-1')}>
      {tags.map((t) => (
        <span key={t} className="inline-flex h-6 items-center gap-1 rounded-md border border-violet-500/25 bg-violet-500/10 pl-2 pr-1 text-xs font-medium text-violet-700 dark:text-violet-300">
          #{t}
          <button onClick={() => onChange(tags.filter((x) => x !== t))} className="rounded p-0.5 hover:bg-violet-500/20" aria-label={`Remove ${t}`}>
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          } else if (e.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1));
        }}
        onBlur={add}
        placeholder={tags.length ? '' : 'Add tag, press Enter'}
        className="h-6 min-w-24 flex-1 bg-transparent px-1 text-[13px] text-fg outline-none placeholder:text-fg-subtle"
      />
    </div>
  );
}

const addDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
};

export function DealPanel({ lead, onPatch }) {
  const [person, setPerson] = useState(lead.contact_person || '');
  const [notes, setNotes] = useState(lead.notes || '');
  const [noteState, setNoteState] = useState('idle'); // idle | dirty | saving | saved | error
  const lastSaved = useRef(lead.notes || '');

  useEffect(() => setPerson(lead.contact_person || ''), [lead.contact_person]);
  useEffect(() => {
    // Only sync notes from the server when the user has no unsaved edit.
    if (noteState === 'idle' || noteState === 'saved') {
      setNotes(lead.notes || '');
      lastSaved.current = lead.notes || '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.notes]);

  const [saveNotes, flushNotes] = useDebouncedCallback(async (text) => {
    if (text === lastSaved.current) {
      setNoteState('saved');
      return;
    }
    setNoteState('saving');
    try {
      await onPatch({ notes: text }, { silent: true });
      lastSaved.current = text;
      setNoteState('saved');
    } catch {
      setNoteState('error');
    }
  }, 800);
  useEffect(() => () => flushNotes(), [flushNotes]);

  const due = toDate(lead.next_action_at);
  const overdue = due && due.getTime() < Date.now();

  return (
    <Section title="Deal & notes" icon={Handshake}>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-[12px] text-fg-subtle">Who we talk with</span>
          <input
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            onBlur={() => person.trim() !== (lead.contact_person || '') && onPatch({ contact_person: person.trim() || null }).catch(() => {})}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            placeholder="e.g. Μαρία (owner)"
            className={cn(inputBase, 'h-8 px-2.5 text-[13px]')}
          />
        </label>
        <NumberField label="Deal value" value={lead.deal_value} onSave={(n) => onPatch({ deal_value: n })} suffix="one-off" />
        <NumberField label="Monthly" value={lead.monthly_value} onSave={(n) => onPatch({ monthly_value: n })} suffix="/ mo" />
        <div className="col-span-2 flex flex-col gap-1">
          <span className="flex items-center justify-between text-[12px] text-fg-subtle">
            <span className="flex items-center gap-1.5">
              <CalendarClock size={12} /> Next follow-up
            </span>
            {due && <span className={cn('num', overdue ? 'text-red-500' : 'text-fg-subtle')}>{overdue ? `overdue · ${timeAgo(due)}` : timeAgo(due)}</span>}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={toDateInput(lead.next_action_at)}
              onChange={(e) => onPatch({ next_action_at: fromDateInput(e.target.value) }).catch(() => {})}
              className={cn(inputBase, 'num h-8 w-40 px-2.5 text-[13px]', overdue && 'border-red-500/40')}
            />
            {[
              ['Tomorrow', 1],
              ['+3 days', 3],
              ['+1 week', 7],
            ].map(([l, n]) => (
              <button
                key={l}
                onClick={() => onPatch({ next_action_at: addDays(n) }).catch(() => {})}
                className="h-8 rounded-lg border border-border bg-surface-2/60 px-2 text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg"
              >
                {l}
              </button>
            ))}
            {lead.next_action_at && (
              <button
                onClick={() => onPatch({ next_action_at: null }).catch(() => {})}
                className="grid h-8 w-8 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2 hover:text-fg"
                aria-label="Clear follow-up"
                title="Clear"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
        <div className="col-span-2 flex flex-col gap-1">
          <span className="text-[12px] text-fg-subtle">Tags</span>
          <TagsEditor tags={lead.tags || []} onChange={(tags) => onPatch({ tags }).catch(() => {})} />
        </div>
        <div className="col-span-2 flex flex-col gap-1">
          <span className="flex items-center justify-between text-[12px] text-fg-subtle">
            <span className="flex items-center gap-1.5">
              <StickyNote size={12} /> Notes
            </span>
            <span className="flex items-center gap-1 text-[11px]">
              {noteState === 'saving' && (
                <>
                  <Loader2 size={11} className="animate-spin" /> Saving…
                </>
              )}
              {noteState === 'saved' && (
                <>
                  <Check size={11} className="text-emerald-500" /> Saved
                </>
              )}
              {noteState === 'dirty' && 'Editing…'}
              {noteState === 'error' && <span className="text-red-500">Not saved, retrying on next edit</span>}
            </span>
          </span>
          <textarea
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setNoteState('dirty');
              saveNotes(e.target.value);
            }}
            onBlur={flushNotes}
            rows={4}
            placeholder="Anything worth remembering: opening hours, who decides, what they liked…"
            className={cn(inputBase, 'min-h-24 resize-y px-2.5 py-2 text-[13px] leading-relaxed')}
          />
        </div>
        {lead.deal_value || lead.monthly_value ? (
          <div className="col-span-2 flex items-center justify-between rounded-lg bg-surface-2/60 px-3 py-2 text-xs text-fg-muted">
            <span>Deal summary</span>
            <span className="num font-medium text-fg">
              {fmtEur(lead.deal_value || 0)}
              {lead.monthly_value ? ` + ${fmtEur(lead.monthly_value)}/mo` : ''}
            </span>
          </div>
        ) : null}
      </div>
    </Section>
  );
}

export default DealPanel;
