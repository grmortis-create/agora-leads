import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Zap, AlertTriangle, Mail, Clock, ShieldCheck, Hand } from 'lucide-react';
import { useOutbox } from '@/lib/status.jsx';
import { fmtTime, toDate } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { useConfirm } from '@/components/ui/Dialog.jsx';
import { Switch } from '@/components/ui/Switch.jsx';
import { Tooltip } from '@/components/ui/Tooltip.jsx';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmtDays = (days = []) => {
  const d = [...days].sort();
  if (d.join() === '1,2,3,4,5') return 'Mon–Fri';
  if (d.length === 7) return 'every day';
  return d.map((x) => DAY[x % 7]).join(', ');
};

/** Toggle with the "are you sure" step when turning auto-send ON. */
export function useAutoSendToggle() {
  const outbox = useOutbox();
  const confirm = useConfirm();
  return useCallback(
    async (on) => {
      if (!outbox) return;
      const s = outbox.status || {};
      if (on) {
        const ok = await confirm({
          title: 'Turn on automatic sending?',
          icon: Zap,
          confirmText: s.smtp_configured === false ? 'Turn on anyway' : 'Turn on auto-send',
          body: (
            <div className="space-y-3">
              <p>
                Agora Leads will send <b className="text-fg">queued e-mails</b> on its own, one at a time, with a random pause between them.
              </p>
              <ul className="space-y-2 text-[13px]">
                <li className="flex gap-2">
                  <Clock size={15} className="mt-0.5 shrink-0 text-fg-subtle" />
                  <span>
                    Only inside the sending window{' '}
                    <b className="text-fg">
                      {s.window?.start || '09:30'}–{s.window?.end || '18:30'}
                    </b>
                    , {fmtDays(s.window?.days || [1, 2, 3, 4, 5])}, up to <b className="text-fg">{s.daily_limit ?? 20}</b> per day.
                  </span>
                </li>
                <li className="flex gap-2">
                  <ShieldCheck size={15} className="mt-0.5 shrink-0 text-fg-subtle" />
                  <span>
                    {s.require_approval !== false
                      ? 'Drafts still need your approval before they are queued.'
                      : 'Approval is OFF: generated messages may be queued and sent without review.'}{' '}
                    Follow-ups stop when a lead replies.
                  </span>
                </li>
                <li className="flex gap-2">
                  <Hand size={15} className="mt-0.5 shrink-0 text-fg-subtle" />
                  <span>Instagram, TikTok, Facebook, WhatsApp and Viber messages are never automatic: you always send them by hand.</span>
                </li>
              </ul>
              {s.smtp_configured === false && (
                <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[13px] text-amber-700 dark:text-amber-300">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                  <span>
                    SMTP is not configured, so nothing can be sent yet.{' '}
                    <Link to="/settings?section=smtp" className="font-medium underline underline-offset-2">
                      Set up e-mail sending
                    </Link>
                  </span>
                </div>
              )}
            </div>
          ),
        });
        if (!ok) return;
      }
      try {
        await outbox.setAutoSend(on);
      } catch { /* toast shown */ }
    },
    [outbox, confirm],
  );
}

export function autoSendSummary(s) {
  if (!s) return 'Loading…';
  if (!s.auto_send) return 'OFF · manual mode';
  const parts = ['ON', `${s.sent_today ?? 0}/${s.daily_limit ?? 0} today`];
  const next = toDate(s.next_send_at);
  if (next) parts.push(`next ${fmtTime(next)}`);
  else if (s.in_window === false) parts.push('outside window');
  else if (!s.queued) parts.push('queue empty');
  return parts.join(' · ');
}

/** Pill in the top bar. */
export function AutoSendPill() {
  const outbox = useOutbox();
  const toggle = useAutoSendToggle();
  const s = outbox?.status;
  const on = !!s?.auto_send;
  const unavailable = !s && outbox?.error;
  return (
    <Tooltip
      content={unavailable ? 'Outbox status unavailable (API not running?)' : on ? 'Queued e-mails are sent automatically' : 'Nothing is sent unless you press Send'}
      side="bottom"
    >
      <div
        className={cn(
          'flex h-8 items-center gap-2.5 rounded-full border pl-3 pr-1.5 text-[12.5px] font-medium transition-colors duration-200',
          on ? 'border-emerald-500/35 bg-emerald-500/10 text-fg' : 'border-border bg-surface-2 text-fg-muted',
        )}
      >
        <span className="flex items-center gap-1.5">
          {on ? (
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
          ) : (
            <Mail size={13} className="text-fg-subtle" />
          )}
          <span className="hidden text-fg-subtle xl:inline">Auto-send</span>
          <span className={cn('num', on && 'text-emerald-600 dark:text-emerald-400')}>{unavailable ? 'offline' : autoSendSummary(s)}</span>
        </span>
        <Switch size="sm" checked={on} disabled={!s} onChange={toggle} tone="success" />
      </div>
    </Tooltip>
  );
}

export default AutoSendPill;
