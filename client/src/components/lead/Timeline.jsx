import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  History,
  Plus,
  StickyNote,
  CircleDot,
  Mail,
  MessageCircle,
  PhoneCall,
  Users,
  Reply,
  ScanSearch,
  UserSearch,
  Bot,
  Receipt,
  CalendarClock,
  CircleX,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  MessageSquareReply,
  Clock,
  Send,
} from 'lucide-react';
import { api } from '@/lib/api.js';
import { cn } from '@/lib/cn.js';
import { channelLabel, fmtDateTime, statusOf, timeAgo, toDate } from '@/lib/format.js';
import { leadChannels } from '@/lib/links.js';
import { inputBase } from '@/components/ui/Input.jsx';
import { Button, Badge, ChannelIcon, EmptyState, Select, useConfirm } from '@/components/ui/index.js';
import { Section } from './Section.jsx';

const TYPE = {
  created: { icon: Sparkles, label: 'Lead created', color: '#64748b' },
  note: { icon: StickyNote, label: 'Note', color: '#eab308' },
  status: { icon: CircleDot, label: 'Status changed', color: '#6366f1' },
  email: { icon: Mail, label: 'E-mail', color: '#6366f1' },
  dm: { icon: MessageCircle, label: 'Direct message', color: '#8b5cf6' },
  call: { icon: PhoneCall, label: 'Call', color: '#0ea5e9' },
  meeting: { icon: Users, label: 'Meeting', color: '#f97316' },
  reply: { icon: Reply, label: 'Reply', color: '#a855f7' },
  audit: { icon: ScanSearch, label: 'Website audit', color: '#14b8a6' },
  enrich: { icon: UserSearch, label: 'Contacts found', color: '#10b981' },
  ai: { icon: Bot, label: 'AI', color: '#d946ef' },
  quote: { icon: Receipt, label: 'Quote', color: '#f59e0b' },
  followup: { icon: CalendarClock, label: 'Follow-up', color: '#0ea5e9' },
  bounce: { icon: CircleX, label: 'Bounced', color: '#ef4444' },
};

const MSG_TONE = { draft: 'neutral', queued: 'info', sending: 'info', sent: 'success', failed: 'danger', cancelled: 'neutral' };

const ts = (v) => toDate(v)?.getTime() || 0;

function parseMeta(m) {
  if (!m) return null;
  if (typeof m === 'object') return m;
  try {
    return JSON.parse(m);
  } catch {
    return null;
  }
}

/** Merge activities + messages, newest first, hiding sent messages already logged as activities. */
function mergeItems(activities = [], messages = []) {
  const acts = activities.map((a) => ({ kind: 'activity', id: `a${a.id}`, at: a.created_at, a, meta: parseMeta(a.meta) }));
  // The server writes meta.message_row_id (the outbox message id) on every sent email/dm/followup/call activity.
  const loggedIds = new Set(acts.map((x) => x.meta?.message_row_id).filter(Boolean));
  const msgs = messages
    .filter((m) => m.status !== 'sent' || !loggedIds.has(m.id))
    .map((m) => ({ kind: 'message', id: `m${m.id}`, at: m.sent_at || m.scheduled_at || m.created_at, m }));
  return [...acts, ...msgs].sort((x, y) => ts(y.at) - ts(x.at));
}

function Direction({ dir }) {
  if (dir === 'out') return <ArrowUpRight size={12} className="text-indigo-500" aria-label="outgoing" />;
  if (dir === 'in') return <ArrowDownLeft size={12} className="text-fuchsia-500" aria-label="incoming" />;
  return null;
}

function Body({ text, className }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 220 || text.split('\n').length > 3;
  return (
    <div className={cn('mt-1.5', className)}>
      <div className={cn('whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-fg-muted', !open && long && 'line-clamp-3')}>{text}</div>
      {long && (
        <button onClick={() => setOpen((o) => !o)} className="mt-0.5 text-[11.5px] font-medium text-accent hover:underline">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

function ActivityItem({ a, meta, onDelete }) {
  const t = TYPE[a.type] || { icon: CircleDot, label: a.type, color: '#64748b' };
  let title = a.subject || t.label;
  let extra = null;
  if (a.type === 'status') {
    const to = meta?.to || meta?.status;
    const from = meta?.from;
    if (to) {
      title = 'Status changed';
      extra = (
        <span className="ml-1 inline-flex items-center gap-1">
          {from && (
            <>
              <Badge size="sm" color={statusOf(from).color} dot>
                {statusOf(from).label}
              </Badge>
              <span className="text-fg-subtle">→</span>
            </>
          )}
          <Badge size="sm" color={statusOf(to).color} dot>
            {statusOf(to).label}
          </Badge>
        </span>
      );
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] font-medium text-fg">{title}</span>
        {extra}
        <Direction dir={a.direction} />
        {a.channel && a.type !== 'status' && (
          <span className="inline-flex items-center gap-1 text-[11.5px] text-fg-subtle">
            <ChannelIcon channel={a.channel} size={11} /> {channelLabel(a.channel)}
          </span>
        )}
        {(a.type === 'note' || a.type === 'reply' || a.type === 'call') && onDelete && (
          <button
            onClick={onDelete}
            className="ml-auto rounded p-1 text-fg-subtle opacity-0 transition-opacity hover:bg-surface-2 hover:text-red-500 group-hover:opacity-100"
            aria-label="Delete"
            title="Delete"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>
      {(a.type !== 'status' || !extra) && <Body text={a.body} />}
    </>
  );
}

function MessageItem({ m }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] font-medium text-fg">{m.subject || (m.step > 0 ? `Follow-up #${m.step}` : `${channelLabel(m.channel)} message`)}</span>
        <Badge size="sm" tone={MSG_TONE[m.status] || 'neutral'}>
          {m.status}
        </Badge>
        <Direction dir="out" />
        <span className="inline-flex items-center gap-1 text-[11.5px] text-fg-subtle">
          <ChannelIcon channel={m.channel} size={11} /> {channelLabel(m.channel)}
        </span>
      </div>
      {m.status === 'queued' && m.scheduled_at && (
        <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-fg-subtle">
          <Clock size={11} /> scheduled {fmtDateTime(m.scheduled_at)}
        </div>
      )}
      {m.error && <div className="mt-1 text-[11.5px] text-red-500">{m.error}</div>}
      <Body text={m.body} />
    </>
  );
}

export function Timeline({ lead, activities, messages, onAddActivity, onChanged }) {
  const [mode, setMode] = useState(null); // 'note' | 'reply'
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [replyChannel, setReplyChannel] = useState('');
  const [saving, setSaving] = useState(false);
  const confirm = useConfirm();
  const items = useMemo(() => mergeItems(activities, messages), [activities, messages]);
  const channels = leadChannels(lead).filter((c) => c !== 'phone');

  const open = (m) => {
    setMode((cur) => (cur === m ? null : m));
    setText('');
    setSubject('');
    setReplyChannel(channels[0] || 'email');
  };

  const save = async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      if (mode === 'note') await onAddActivity({ type: 'note', direction: 'internal', body: text.trim() });
      else
        await onAddActivity({
          type: 'reply',
          direction: 'in',
          channel: replyChannel || undefined,
          subject: subject.trim() || undefined,
          body: text.trim(),
        });
      toast.success(mode === 'note' ? 'Note added' : 'Reply logged');
      setMode(null);
      setText('');
    } catch {
      /* toasted */
    } finally {
      setSaving(false);
    }
  };

  const del = async (a) => {
    if (!(await confirm({ title: 'Delete this entry?', danger: true, confirmText: 'Delete', body: 'It is removed from the timeline.' }))) return;
    try {
      await api.del(`/activities/${a.id}`);
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <Section
      title="Timeline"
      icon={History}
      subtitle={items.length ? `${items.length} entries` : null}
      actions={
        <>
          <Button size="xs" variant={mode === 'note' ? 'secondary' : 'ghost'} icon={Plus} onClick={() => open('note')}>
            Add note
          </Button>
          <Button size="xs" variant={mode === 'reply' ? 'secondary' : 'ghost'} icon={MessageSquareReply} onClick={() => open('reply')}>
            Log reply
          </Button>
        </>
      }
    >
      {mode && (
        <div className="animate-pop-in mb-4 space-y-2 rounded-lg border border-border bg-surface-2/50 p-3">
          {mode === 'reply' && (
            <div className="grid grid-cols-[150px_1fr] gap-2">
              <Select
                size="sm"
                value={replyChannel}
                onChange={(e) => setReplyChannel(e.target.value)}
                options={(channels.length ? channels : ['email']).concat(['phone', 'in_person']).filter((v, i, a) => a.indexOf(v) === i).map((c) => ({ value: c, label: channelLabel(c) }))}
              />
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject (optional)" className={cn(inputBase, 'h-8 px-2.5 text-[13px]')} />
            </div>
          )}
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && save()}
            rows={mode === 'reply' ? 4 : 3}
            placeholder={mode === 'note' ? 'Write a note…' : 'Paste their reply here…'}
            className={cn(inputBase, 'px-2.5 py-2 text-[13px] leading-relaxed')}
          />
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] text-fg-subtle">
              {mode === 'reply' ? 'Moves the lead to “Replied” and stops queued follow-ups' : 'Ctrl+Enter to save'}
            </span>
            <div className="flex gap-1.5">
              <Button size="xs" variant="ghost" onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button size="xs" variant="primary" icon={mode === 'note' ? StickyNote : Reply} loading={saving} disabled={!text.trim()} onClick={save}>
                {mode === 'note' ? 'Add note' : 'Log reply'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState compact icon={Send} title="Nothing here yet" description="Messages, replies, calls, notes and status changes will appear here." />
      ) : (
        <ol className="relative">
          {items.map((it, i) => {
            const isAct = it.kind === 'activity';
            const t = isAct ? TYPE[it.a.type] || { icon: CircleDot, color: '#64748b' } : null;
            const Icon = isAct ? t.icon : null;
            const color = isAct ? (it.a.type === 'reply' ? '#d946ef' : t.color) : '#6366f1';
            const last = i === items.length - 1;
            return (
              <li key={it.id} className="group relative flex gap-3 pb-4 last:pb-0">
                {!last && <span className="absolute left-[13px] top-7 bottom-0 w-px bg-border" />}
                <span
                  className="relative z-[1] mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border"
                  style={{
                    color,
                    backgroundColor: `color-mix(in srgb, ${color} 12%, var(--surface))`,
                    borderColor: `color-mix(in srgb, ${color} 28%, transparent)`,
                  }}
                >
                  {Icon ? <Icon size={13} /> : <ChannelIcon channel={it.m.channel} size={13} />}
                </span>
                <div className={cn('min-w-0 flex-1 pt-0.5', isAct && it.a.type === 'reply' && 'rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/5 px-2.5 py-2 -mt-1')}>
                  {isAct ? <ActivityItem a={it.a} meta={it.meta} onDelete={() => del(it.a)} /> : <MessageItem m={it.m} />}
                  <div className="mt-1 text-[11px] text-fg-subtle" title={fmtDateTime(it.at)}>
                    {timeAgo(it.at)} · {fmtDateTime(it.at)}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

export default Timeline;
