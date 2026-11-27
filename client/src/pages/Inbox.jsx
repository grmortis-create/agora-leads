import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Inbox as InboxIcon, MailCheck, AlertTriangle, ArrowUpRight, ChevronDown, Sparkles, ArrowRight, Settings } from 'lucide-react';
import { api, qs } from '@/lib/api.js';
import { useApi, useNow } from '@/lib/hooks.js';
import { useEvent } from '@/lib/events.jsx';
import { useInbox, useOutbox } from '@/lib/status.jsx';
import { useLeadDrawer } from '@/lib/drawer.js';
import { useLeadActions } from '@/lib/leads.js';
import { channelLabel, fmtDateTime, fmtNum, statusOf, timeAgo } from '@/lib/format.js';
import { cn } from '@/lib/cn.js';
import { Avatar, Badge, Button, ChannelIcon, EmptyState, ErrorState, PageHeader, SkeletonRows, StatusPill, Tabs } from '@/components/ui/index.js';
import { CLASSES, classOf, getClassification, getMeta } from '@/components/inbox/classification.js';

const LIMIT = 50;

function ClassChip({ cls }) {
  if (!cls) return null;
  const c = classOf(cls.label);
  return (
    <Badge color={c.color} size="sm">
      <c.icon size={11} />
      {c.label}
    </Badge>
  );
}

function ReplyCard({ a, now, onOpenLead, onApply, applying }) {
  const [open, setOpen] = useState(false);
  const cls = getClassification(a);
  const meta = getMeta(a);
  const from = a.from || meta.from || meta.from_addr || '';
  const suggested = cls?.suggested_status;
  const already = suggested && suggested === a.lead_status;
  const body = a.body || '';
  const long = body.length > 280 || body.split('\n').length > 4;

  return (
    <article className="card group p-4 transition-colors hover:border-border-strong">
      <div className="flex items-start gap-3.5">
        <Avatar name={a.lead_name || from || '?'} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button onClick={() => onOpenLead(a.lead_id)} className="truncate text-left text-[14px] font-semibold text-fg hover:text-accent hover:underline">
              {a.lead_name || `Lead #${a.lead_id}`}
            </button>
            {a.lead_status && <StatusPill status={a.lead_status} size="sm" />}
            <ClassChip cls={cls} />
            <span className="ml-auto shrink-0 text-xs text-fg-subtle" title={fmtDateTime(a.created_at)}>
              {timeAgo(a.created_at, now)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-fg-subtle">
            <ChannelIcon channel={a.channel || 'email'} size={12} />
            {channelLabel(a.channel || 'email')}
            {from && <span className="truncate">· {from}</span>}
          </div>

          {a.subject && <div className="mt-2.5 text-[13.5px] font-medium text-fg">{a.subject}</div>}
          {body && (
            <div className={cn('mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-fg-muted', !open && 'line-clamp-3')}>{body}</div>
          )}
          {long && (
            <button onClick={() => setOpen((o) => !o)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-fg-subtle hover:text-fg">
              {open ? 'Show less' : 'Show full reply'}
              <ChevronDown size={13} className={cn('transition-transform', open && 'rotate-180')} />
            </button>
          )}

          {(cls?.summary || suggested) && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2/50 px-3 py-2">
              <Sparkles size={14} className="shrink-0 text-violet-500" />
              <div className="min-w-0 flex-1 text-[12.5px] text-fg-muted">
                {cls?.summary || 'AI suggests a status change.'}
                {suggested && (
                  <span className="ml-1 inline-flex items-center gap-1 text-fg-subtle">
                    · Suggested:
                    <span className="inline-flex items-center gap-1 font-medium text-fg">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusOf(suggested).color }} />
                      {statusOf(suggested).label}
                    </span>
                  </span>
                )}
              </div>
              {suggested && (
                <Button size="xs" variant={already ? 'ghost' : 'primary'} icon={already ? undefined : ArrowRight} disabled={already} loading={applying} onClick={() => onApply(a, suggested)}>
                  {already ? 'Applied' : `Apply “${statusOf(suggested).label}”`}
                </Button>
              )}
            </div>
          )}
        </div>
        <Button size="sm" variant="ghost" iconRight={ArrowUpRight} onClick={() => onOpenLead(a.lead_id)} className="shrink-0 opacity-70 group-hover:opacity-100">
          Open
        </Button>
      </div>
    </article>
  );
}

export default function Inbox() {
  const [limit, setLimit] = useState(LIMIT);
  const [filter, setFilter] = useState('all');
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(null);
  const now = useNow(30000);
  const { data, error, loading, refetch, setData } = useApi(`/inbox${qs({ page: 1, limit })}`);
  const { markSeen } = useInbox();
  const outbox = useOutbox();
  const s = outbox?.status;
  const { openLead } = useLeadDrawer();
  const { patch } = useLeadActions();

  useEffect(() => {
    markSeen();
  }, [markSeen]);
  useEvent('reply', () => {
    refetch();
    setTimeout(markSeen, 50);
  });

  const items = useMemo(() => data?.items || [], [data]);
  const total = data?.total ?? items.length;
  const counts = useMemo(() => {
    const c = { all: items.length };
    for (const a of items) {
      const k = getClassification(a)?.label || 'unclassified';
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [items]);
  const shown = filter === 'all' ? items : items.filter((a) => (getClassification(a)?.label || 'unclassified') === filter);

  const tabs = [
    { key: 'all', label: 'All', count: counts.all },
    ...Object.entries(CLASSES)
      .filter(([k]) => counts[k])
      .map(([k, c]) => ({ key: k, label: c.label, count: counts[k] })),
    ...(counts.unclassified ? [{ key: 'unclassified', label: 'Unclassified', count: counts.unclassified }] : []),
  ];

  const checkNow = async () => {
    setChecking(true);
    try {
      const r = await api.post('/outbox/check-replies');
      const n = r?.new_replies ?? 0;
      toast.success(n ? `${n} new ${n === 1 ? 'reply' : 'replies'}` : `No new replies (${r?.checked ?? 0} checked)`);
      refetch();
      outbox?.refresh?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setChecking(false);
    }
  };

  const apply = async (a, status) => {
    setApplying(a.id);
    try {
      await patch(a.lead_id, { status });
      setData((d) => (d ? { ...d, items: d.items.map((x) => (x.lead_id === a.lead_id ? { ...x, lead_status: status } : x)) } : d));
      toast.success(`${a.lead_name} → ${statusOf(status).label}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setApplying(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        icon={InboxIcon}
        title="Inbox"
        description={
          s?.imap_last_check
            ? `Replies from your leads · last checked ${timeAgo(s.imap_last_check, now)}`
            : 'Replies from your leads, with AI classification and a suggested next status'
        }
        actions={
          <Button variant="primary" icon={MailCheck} loading={checking} onClick={checkNow}>
            Check now
          </Button>
        }
      />

      {s && s.imap_configured === false && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3">
          <AlertTriangle size={17} className="shrink-0 text-amber-500" />
          <div className="min-w-0 flex-1 text-[13px] text-fg-muted">
            <b className="text-fg">Reply detection is off.</b> Connect your mailbox (IMAP) so replies are detected, classified and added to each lead automatically. You can still log
            replies by hand from the lead drawer.
          </div>
          <Button as={Link} to="/settings?section=imap" size="sm" icon={Settings}>
            Set up IMAP
          </Button>
        </div>
      )}
      {s?.imap_error && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/8 px-4 py-3 text-[13px] text-fg-muted">
          <AlertTriangle size={17} className="shrink-0 text-danger" />
          <span className="min-w-0 flex-1">
            <b className="text-fg">Last mailbox check failed:</b> {s.imap_error}
          </span>
          <Button as={Link} to="/settings?section=imap" size="sm" variant="ghost">
            Settings
          </Button>
        </div>
      )}

      {items.length > 0 && <Tabs variant="pill" tabs={tabs} value={filter} onChange={setFilter} className="mb-4" />}

      {error && !data ? (
        <div className="card">
          <ErrorState error={error} onRetry={() => refetch()} title="Could not load replies" />
        </div>
      ) : loading && !data ? (
        <div className="card p-5">
          <SkeletonRows rows={5} />
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={InboxIcon}
            title="No replies yet"
            description="When a lead answers one of your e-mails it shows up here. For DMs, paste their reply with “Log reply” in the lead drawer."
            action={
              <>
                <Button variant="primary" icon={MailCheck} loading={checking} onClick={checkNow}>
                  Check now
                </Button>
                <Button as={Link} to="/outbox" variant="ghost">
                  Go to outbox
                </Button>
              </>
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {shown.map((a) => (
            <ReplyCard key={a.id} a={a} now={now} onOpenLead={openLead} onApply={apply} applying={applying === a.id} />
          ))}
          {shown.length === 0 && <div className="py-10 text-center text-sm text-fg-subtle">No replies in this group.</div>}
          <div className="flex items-center justify-between px-1 py-2 text-xs text-fg-subtle">
            <span className="num">
              Showing {fmtNum(items.length)} of {fmtNum(total)} replies
            </span>
            {total > items.length && (
              <Button size="xs" variant="ghost" onClick={() => setLimit((l) => l + LIMIT)} loading={loading}>
                Load more
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
