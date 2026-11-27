import { Link } from 'react-router-dom';
import { Zap, Clock, CalendarClock, ShieldCheck, Mail, MailCheck, Hand, AlertTriangle, CheckCircle2, ArrowUpRight } from 'lucide-react';
import { useOutbox } from '@/lib/status.jsx';
import { fmtTime, fmtDateTime, timeAgo, toDate } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { useAutoSendToggle, fmtDays } from '@/components/layout/AutoSend.jsx';
import { Switch, ProgressBar, Skeleton, Badge } from '@/components/ui/index.js';

function Cell({ icon: Icon, label, children, sub }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface-2/50 px-4 py-3">
      <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-fg-subtle">
        <Icon size={13} />
        {label}
      </div>
      <div className="mt-1.5 text-[15px] font-semibold text-fg">{children}</div>
      {sub && <div className="mt-1 text-xs text-fg-subtle">{sub}</div>}
    </div>
  );
}

export function AutoSendCard() {
  const outbox = useOutbox();
  const toggle = useAutoSendToggle();
  const s = outbox?.status;
  const on = !!s?.auto_send;

  if (!s) {
    return (
      <div className="card p-5">
        {outbox?.error ? (
          <div className="flex items-center gap-3 text-sm text-fg-muted">
            <AlertTriangle size={18} className="text-warning" />
            Outbox status is unavailable: {outbox.error.message}
          </div>
        ) : (
          <div className="space-y-4">
            <Skeleton className="h-6 w-72" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const next = toDate(s.next_send_at);
  const limit = Number(s.daily_limit) || 0;
  const sent = Number(s.sent_today) || 0;

  return (
    <div className={cn('card relative overflow-hidden p-5', on && 'border-emerald-500/30')}>
      {on && <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />}
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <span
            className={cn(
              'grid h-11 w-11 shrink-0 place-items-center rounded-xl border',
              on ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-500' : 'border-border bg-surface-2 text-fg-muted',
            )}
          >
            <Zap size={20} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Automatic e-mail sending</h2>
              {on ? (
                <Badge tone="success" dot>
                  ON
                </Badge>
              ) : (
                <Badge tone="neutral">OFF · manual mode</Badge>
              )}
            </div>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-fg-muted">
              {on
                ? 'Queued e-mails are sent one by one inside the sending window, with a random pause between them.'
                : 'Nothing leaves your outbox unless you press Send. Turn this on to send queued e-mails on a schedule.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-fg-muted">{on ? 'Sending automatically' : 'Auto-send off'}</span>
          <Switch size="lg" checked={on} onChange={toggle} tone="success" />
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <Cell icon={Mail} label="Sent today" sub={limit ? `${Math.max(0, limit - sent)} left today` : 'No daily limit'}>
          <span className="num">
            {sent}
            <span className="text-fg-subtle"> / {limit || '∞'}</span>
          </span>
          {limit > 0 && <ProgressBar value={sent} max={limit} color={sent >= limit ? 'var(--warning)' : 'var(--success)'} height={5} className="mt-2" />}
        </Cell>
        <Cell
          icon={Clock}
          label="Sending window"
          sub={
            <span className="flex items-center gap-1.5">
              <span className={cn('h-1.5 w-1.5 rounded-full', s.in_window ? 'bg-emerald-500' : 'bg-fg-subtle')} />
              {s.in_window ? 'Open now' : 'Closed now'} · {fmtDays(s.window?.days || [])}
            </span>
          }
        >
          <span className="num">
            {s.window?.start || '—'}–{s.window?.end || '—'}
          </span>
        </Cell>
        <Cell icon={CalendarClock} label="Next send" sub={next ? fmtDateTime(next) : on ? (s.queued ? 'Waiting for the window' : 'Queue is empty') : 'Auto-send is off'}>
          <span className="num">{on && next ? fmtTime(next) : '—'}</span>
        </Cell>
        <Cell icon={ShieldCheck} label="Approval" sub={s.require_approval !== false ? 'Drafts wait for you to approve' : 'Generated messages can be queued directly'}>
          {s.require_approval !== false ? 'Required' : 'Not required'}
        </Cell>
        <Cell
          icon={Mail}
          label="SMTP (sending)"
          sub={
            <Link to="/settings?section=smtp" className="inline-flex items-center gap-0.5 text-accent hover:underline">
              {s.smtp_configured ? 'Settings' : 'Set up now'} <ArrowUpRight size={11} />
            </Link>
          }
        >
          {s.smtp_configured ? (
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 size={15} /> Configured
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <AlertTriangle size={15} /> Not set
            </span>
          )}
        </Cell>
        <Cell
          icon={MailCheck}
          label="Reply detection (IMAP)"
          sub={
            s.imap_error ? (
              <span className="text-danger" title={s.imap_error}>
                {String(s.imap_error).slice(0, 60)}
              </span>
            ) : s.imap_last_check ? (
              `Checked ${timeAgo(s.imap_last_check)}`
            ) : (
              <Link to="/settings?section=imap" className="inline-flex items-center gap-0.5 text-accent hover:underline">
                Settings <ArrowUpRight size={11} />
              </Link>
            )
          }
        >
          {s.imap_configured ? (
            <span className={cn('flex items-center gap-1.5', s.imap_error ? 'text-danger' : 'text-emerald-600 dark:text-emerald-400')}>
              {s.imap_error ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />} {s.imap_error ? 'Error' : 'Active'}
            </span>
          ) : (
            <span className="text-fg-muted">Off</span>
          )}
        </Cell>
      </div>

      <div className="relative mt-4 flex items-start gap-2.5 rounded-lg border border-border bg-surface-2/40 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-fg-muted">
        <Hand size={15} className="mt-0.5 shrink-0 text-fg-subtle" />
        <span>
          Auto-send only sends <b className="text-fg">e-mail</b>. Instagram, TikTok, Facebook, WhatsApp and Viber messages are always sent by hand (copy &amp; open), to protect
          your accounts from being flagged as spam.
        </span>
      </div>
    </div>
  );
}

export default AutoSendCard;
