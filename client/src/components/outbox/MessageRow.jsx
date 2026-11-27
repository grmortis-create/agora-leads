import { useState } from 'react';
import { Check, PenLine, Send, Ban, Trash2, RotateCcw, ChevronDown, Bot, Copy, AlertTriangle, Repeat } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { channelLabel, categoryLabel, fmtDateTime, timeAgo } from '@/lib/format.js';
import { copyText } from '@/lib/links.js';
import { Avatar, Badge, Button, Checkbox, ChannelIcon, Tooltip, StatusPill } from '@/components/ui/index.js';
import { sendLabel } from './useSendMessage.jsx';

function timeCell(m, now) {
  switch (m.status) {
    case 'sent':
      return { label: 'Sent', at: m.sent_at || m.updated_at };
    case 'queued':
    case 'sending':
      return m.scheduled_at ? { label: m.status === 'sending' ? 'Sending' : 'Scheduled', at: m.scheduled_at } : { label: 'Queued', at: m.updated_at || m.created_at };
    case 'failed':
      return { label: 'Failed', at: m.updated_at || m.created_at };
    case 'cancelled':
      return { label: 'Cancelled', at: m.updated_at || m.created_at };
    default:
      return { label: 'Created', at: m.created_at, now };
  }
}

export function MessageRow({ m, now, selected, onSelect, onOpenLead, onEdit, onApprove, onSend, onCancel, onRequeue, onDelete, busy }) {
  const [open, setOpen] = useState(false);
  const t = timeCell(m, now);
  const editable = ['draft', 'queued', 'failed', 'cancelled'].includes(m.status);
  const preview = (m.body || '').replace(/\s+/g, ' ').trim();

  return (
    <div className={cn('group border-b border-border last:border-b-0 transition-colors', selected ? 'bg-accent-soft/60' : 'hover:bg-surface-2/50')}>
      <div className="grid cursor-pointer grid-cols-[20px_minmax(160px,1.1fr)_minmax(130px,0.9fr)_minmax(200px,2.2fr)_110px_310px] items-center gap-4 px-4 py-3" onClick={() => setOpen((o) => !o)}>
        <div onClick={(e) => e.stopPropagation()}>
          <Checkbox checked={selected} onChange={(v) => onSelect(m.id, v)} />
        </div>

        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={m.lead_name || '?'} size={30} />
          <div className="min-w-0">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenLead(m.lead_id);
              }}
              className="block max-w-full truncate text-left text-[13.5px] font-medium text-fg hover:text-accent hover:underline"
            >
              {m.lead_name || `Lead #${m.lead_id}`}
            </button>
            <div className="truncate text-[11.5px] text-fg-subtle">{[categoryLabel(m.lead_category), m.lead_city].filter((x) => x && x !== '—').join(' · ')}</div>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg">
            <ChannelIcon channel={m.channel} size={14} className="shrink-0 text-fg-muted" />
            {channelLabel(m.channel)}
            {m.step > 0 && (
              <Tooltip content={`Follow-up #${m.step}`}>
                <Repeat size={12} className="text-fg-subtle" />
              </Tooltip>
            )}
          </div>
          <div className="truncate text-[11.5px] text-fg-subtle" title={m.to_addr}>
            {m.to_addr || '—'}
          </div>
        </div>

        <div className="min-w-0">
          {m.subject && <div className="truncate text-[13px] font-medium text-fg">{m.subject}</div>}
          <div className={cn('truncate text-[12.5px] text-fg-muted', !m.subject && 'text-fg')}>{preview || <span className="italic text-fg-subtle">Empty message</span>}</div>
          {m.error && (
            <div className="mt-0.5 flex items-center gap-1 truncate text-[11.5px] text-danger" title={m.error}>
              <AlertTriangle size={11} className="shrink-0" />
              {m.error}
            </div>
          )}
        </div>

        <div className="min-w-0 text-right">
          <div className="text-[11px] text-fg-subtle">{t.label}</div>
          <div className="num text-[12.5px] text-fg-muted" title={fmtDateTime(t.at)}>
            {m.status === 'queued' && m.scheduled_at ? fmtDateTime(t.at) : timeAgo(t.at, now)}
          </div>
          {m.provider && (
            <div className="mt-0.5 flex items-center justify-end gap-1 truncate text-[10.5px] text-fg-subtle" title={`Written by ${m.provider}`}>
              <Bot size={10} /> {m.provider}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {m.status === 'draft' && (
            <Button size="sm" variant="secondary" icon={Check} onClick={() => onApprove(m)} disabled={busy}>
              Approve
            </Button>
          )}
          {['draft', 'queued', 'failed'].includes(m.status) && (
            <Tooltip content={m.channel === 'email' ? 'Send with SMTP now' : `${sendLabel(m)}, then confirm you sent it`}>
              <Button size="sm" variant={m.channel === 'email' ? 'primary' : 'secondary'} icon={m.channel === 'email' ? Send : Copy} onClick={() => onSend(m)} disabled={busy}>
                {sendLabel(m, true)}
              </Button>
            </Tooltip>
          )}
          {m.status === 'cancelled' && (
            <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => onRequeue(m, 'draft')} disabled={busy}>
              Restore
            </Button>
          )}
          {m.status === 'failed' && m.channel === 'email' && (
            <Tooltip content="Put back in the queue">
              <Button size="icon" variant="ghost" icon={RotateCcw} onClick={() => onRequeue(m, 'queued')} aria-label="Retry" disabled={busy} />
            </Tooltip>
          )}
          {editable && (
            <Tooltip content="Edit">
              <Button size="icon" variant="ghost" icon={PenLine} onClick={() => onEdit(m)} aria-label="Edit" />
            </Tooltip>
          )}
          {m.status === 'queued' && (
            <Tooltip content="Cancel (remove from queue)">
              <Button size="icon" variant="ghost" icon={Ban} onClick={() => onCancel(m)} aria-label="Cancel" disabled={busy} />
            </Tooltip>
          )}
          {m.status !== 'sending' && m.status !== 'sent' && (
            <Tooltip content="Delete">
              <Button size="icon" variant="ghost" icon={Trash2} onClick={() => onDelete(m)} aria-label="Delete" className="hover:!text-red-500" />
            </Tooltip>
          )}
          {m.status === 'sent' && (
            <Tooltip content="Copy text">
              <Button size="icon" variant="ghost" icon={Copy} onClick={() => copyText(m.body)} aria-label="Copy text" />
            </Tooltip>
          )}
          <ChevronDown size={15} className={cn('ml-1 text-fg-subtle transition-transform', open && 'rotate-180')} />
        </div>
      </div>

      {open && (
        <div className="animate-fade-in px-4 pb-4 pl-[60px]">
          <div className="rounded-xl border border-border bg-surface-2/50 p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[11.5px] text-fg-subtle">
              {m.lead_status && <StatusPill status={m.lead_status} size="sm" />}
              <span>Created {fmtDateTime(m.created_at)}</span>
              {m.scheduled_at && <span>· Scheduled {fmtDateTime(m.scheduled_at)}</span>}
              {m.sent_at && <span>· Sent {fmtDateTime(m.sent_at)}</span>}
              {m.auto ? <Badge size="sm" tone="info">auto</Badge> : null}
              {m.template_id ? <Badge size="sm">template #{m.template_id}</Badge> : null}
            </div>
            {m.subject && <div className="mb-2 text-sm font-semibold text-fg">{m.subject}</div>}
            <div className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-fg">{m.body}</div>
            {m.error && <div className="mt-3 rounded-lg border border-red-500/25 bg-red-500/8 px-3 py-2 text-xs text-danger">{m.error}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export default MessageRow;
