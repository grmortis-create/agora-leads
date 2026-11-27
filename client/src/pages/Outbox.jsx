import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Send, FileText, Clock, CheckCheck, AlertTriangle, Search, Check, Ban, Trash2, Users, RefreshCw, X } from 'lucide-react';
import { CHANNELS } from '@shared/constants.js';
import { api, qs } from '@/lib/api.js';
import { useApi, useDebounced, useNow } from '@/lib/hooks.js';
import { useEvent } from '@/lib/events.jsx';
import { useLeadDrawer } from '@/lib/drawer.js';
import { useOutbox } from '@/lib/status.jsx';
import { fmtNum } from '@/lib/format.js';
import { Button, Input, Select, Tabs, PageHeader, ErrorState, EmptyState, SkeletonRows, Checkbox, useConfirm } from '@/components/ui/index.js';
import { AutoSendCard } from '@/components/outbox/AutoSendCard.jsx';
import { MessageRow } from '@/components/outbox/MessageRow.jsx';
import { EditMessageDialog } from '@/components/outbox/EditMessageDialog.jsx';
import { useSendMessage } from '@/components/outbox/useSendMessage.jsx';

const TABS = {
  draft: { status: 'draft', label: 'Drafts', icon: FileText },
  queued: { status: 'queued,sending', label: 'Queued', icon: Clock },
  sent: { status: 'sent', label: 'Sent', icon: CheckCheck },
  failed: { status: 'failed,cancelled', label: 'Failed', icon: AlertTriangle },
};
const EMPTY = {
  draft: {
    title: 'No drafts',
    description: 'Select leads on the Leads page and use "Write pitches" to let AI draft personalised messages. They land here for review.',
  },
  queued: { title: 'Nothing queued', description: 'Approve drafts to queue them. Queued e-mails are sent by auto-send, or by you with "Send now".' },
  sent: { title: 'Nothing sent yet', description: 'Messages you send (by e-mail or by hand) show up here.' },
  failed: { title: 'No failed messages', description: 'Great: every message went through.' },
};
const LIMIT = 50;

function useTabCounts(tick, tag) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let alive = true;
    Promise.all(
      Object.entries(TABS).map(([k, t]) =>
        api
          .get(`/messages${qs({ status: t.status, tag, limit: 1 })}`)
          .then((r) => [k, r?.total ?? r?.items?.length ?? 0])
          .catch(() => [k, null]),
      ),
    ).then((pairs) => alive && setCounts(Object.fromEntries(pairs)));
    return () => {
      alive = false;
    };
  }, [tick, tag]);
  return counts;
}

export default function Outbox() {
  const [tab, setTab] = useState('draft');
  const [sp, setSp] = useSearchParams();
  const tag = sp.get('tag') || '';
  const [q, setQ] = useState('');
  const [channel, setChannel] = useState('');
  const [limit, setLimit] = useState(LIMIT);
  const [selected, setSelected] = useState(() => new Set());
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const dq = useDebounced(q, 250);
  const now = useNow(30000);
  const { openLead } = useLeadDrawer();
  const outbox = useOutbox();
  const confirm = useConfirm();
  const send = useSendMessage();

  const path = `/messages${qs({ status: TABS[tab].status, channel, tag, q: dq, page: 1, limit })}`;
  const { data, error, loading, refetch } = useApi(path);
  const counts = useTabCounts(tick, tag);
  const items = useMemo(() => data?.items || [], [data]);
  const total = data?.total ?? items.length;

  useEffect(() => {
    setSelected(new Set());
    setLimit(LIMIT);
  }, [tab, channel, dq, tag]);

  const refreshTimer = useRef(null);
  const refreshAll = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      refetch();
      setTick((t) => t + 1);
      outbox?.refresh?.();
    }, 350);
  }, [refetch, outbox]);
  useEffect(() => () => clearTimeout(refreshTimer.current), []);
  useEvent(['message', 'outbox'], refreshAll);

  const run = async (fn, ok) => {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) toast.success(typeof ok === 'function' ? ok(r) : ok);
      return r;
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
      refreshAll();
    }
  };

  const approve = (ids) => run(() => api.post('/messages/approve', { ids }), (r) => `${r?.affected ?? ids.length} approved and queued`);
  const approveAll = async () => {
    const n = counts.draft ?? items.length;
    const ok = await confirm({
      title: `Approve all ${n ? fmtNum(n) : ''} drafts?`,
      body: outbox?.status?.auto_send
        ? 'They move to the queue. Auto-send is ON, so the e-mails will start going out inside the sending window. DM drafts still need to be sent by hand.'
        : 'They move to the queue. Auto-send is OFF, so nothing is sent until you turn it on or press "Send now".',
      confirmText: 'Approve all',
    });
    if (ok) run(() => api.post('/messages/approve', { all: true }), (r) => `${r?.affected ?? 'All'} drafts approved`);
  };
  const cancel = (ids) => run(() => api.post('/messages/cancel', { ids }), (r) => `${r?.affected ?? ids.length} removed from the queue`);
  const cancelAllQueued = async () => {
    const ok = await confirm({ title: 'Cancel every queued message?', body: 'Nothing queued will be sent. You can restore them from the Failed tab.', danger: true, confirmText: 'Cancel all' });
    if (ok) run(() => api.post('/messages/cancel', { all_queued: true }), (r) => `${r?.affected ?? 'All'} queued messages cancelled`);
  };
  const remove = async (list) => {
    const ok = await confirm({
      title: list.length === 1 ? 'Delete this message?' : `Delete ${list.length} messages?`,
      body: 'This cannot be undone.',
      danger: true,
      confirmText: 'Delete',
    });
    if (!ok) return;
    run(async () => {
      for (const m of list) await api.del(`/messages/${m.id}`);
    }, list.length === 1 ? 'Message deleted' : `${list.length} messages deleted`);
  };
  const requeue = (m, status) => run(() => api.patch(`/messages/${m.id}`, { status }), status === 'queued' ? 'Back in the queue' : 'Restored as draft');
  const doSend = async (m) => {
    const ok = await send(m);
    if (ok) refreshAll();
  };

  const selectedItems = items.filter((m) => selected.has(m.id));
  const allSelected = items.length > 0 && selectedItems.length === items.length;
  const toggleSel = (id, v) =>
    setSelected((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });

  const tabs = Object.entries(TABS).map(([key, t]) => ({ key, label: t.label, icon: t.icon, count: counts[key] ?? undefined }));

  return (
    <div>
      <PageHeader
        icon={Send}
        title="Outbox"
        description="Review, approve and send your outreach. E-mail can go out automatically; DMs are always sent by hand."
        actions={
          <Button as={Link} to="/leads" icon={Users}>
            Write pitches
          </Button>
        }
      />

      <AutoSendCard />

      <div className="mt-6">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Input icon={Search} size="sm" placeholder="Search lead, address, text…" value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
          <Select
            size="sm"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            placeholder="All channels"
            options={CHANNELS.filter((c) => !['sms', 'in_person'].includes(c.key)).map((c) => ({ value: c.key, label: c.label }))}
            className="w-44"
          />
          {tag && (
            <Button size="sm" variant="secondary" icon={X} onClick={() => setSp({})} title="Show the messages of all leads">
              Only tag: {tag}
            </Button>
          )}
          <Button size="icon" variant="ghost" icon={RefreshCw} onClick={refreshAll} aria-label="Refresh" />
          <div className="ml-auto flex items-center gap-2">
            {tab === 'draft' && (counts.draft ?? items.length) > 0 && (
              <Button variant="primary" size="sm" icon={CheckCheck} onClick={approveAll} disabled={busy}>
                Approve all drafts
              </Button>
            )}
            {tab === 'queued' && (counts.queued ?? items.length) > 0 && (
              <Button variant="danger" size="sm" icon={Ban} onClick={cancelAllQueued} disabled={busy}>
                Cancel all queued
              </Button>
            )}
          </div>
        </div>

        {selectedItems.length > 0 && (
          <div className="animate-pop-in mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2">
            <span className="num px-1 text-[13px] font-medium text-fg">{selectedItems.length} selected</span>
            <div className="mx-1 h-4 w-px bg-border-strong" />
            {selectedItems.some((m) => m.status === 'draft') && (
              <Button size="sm" icon={Check} onClick={() => approve(selectedItems.filter((m) => m.status === 'draft').map((m) => m.id))} disabled={busy}>
                Approve
              </Button>
            )}
            {selectedItems.some((m) => m.status === 'queued') && (
              <Button size="sm" icon={Ban} onClick={() => cancel(selectedItems.filter((m) => m.status === 'queued').map((m) => m.id))} disabled={busy}>
                Cancel
              </Button>
            )}
            {selectedItems.some((m) => !['sent', 'sending'].includes(m.status)) && (
              <Button size="sm" variant="danger" icon={Trash2} onClick={() => remove(selectedItems.filter((m) => !['sent', 'sending'].includes(m.status)))} disabled={busy}>
                Delete
              </Button>
            )}
            <Button size="sm" variant="ghost" icon={X} onClick={() => setSelected(new Set())} className="ml-auto">
              Clear
            </Button>
          </div>
        )}

        <div className="card mt-3 overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[1040px]">
              <div className="grid grid-cols-[20px_minmax(160px,1.1fr)_minmax(130px,0.9fr)_minmax(200px,2.2fr)_110px_310px] items-center gap-4 border-b border-border bg-surface-2/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">
                <Checkbox
                  checked={allSelected}
                  indeterminate={!allSelected && selectedItems.length > 0}
                  onChange={(v) => setSelected(v ? new Set(items.map((m) => m.id)) : new Set())}
                  disabled={!items.length}
                />
                <span>Lead</span>
                <span>Channel · to</span>
                <span>Message</span>
                <span className="text-right">When</span>
                <span />
              </div>
              {error && !data ? (
                <ErrorState error={error} onRetry={() => refetch()} title="Could not load messages" />
              ) : loading && !data ? (
                <div className="p-4">
                  <SkeletonRows rows={6} />
                </div>
              ) : items.length === 0 ? (
                <EmptyState
                  compact
                  icon={TABS[tab].icon}
                  title={dq || channel ? 'No messages match these filters' : EMPTY[tab].title}
                  description={dq || channel ? 'Try another search or channel.' : EMPTY[tab].description}
                  action={
                    tab === 'draft' && !dq && !channel ? (
                      <Button as={Link} to="/leads" variant="primary" size="sm" icon={Users}>
                        Write pitches from the Leads page
                      </Button>
                    ) : null
                  }
                />
              ) : (
                <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                  {items.map((m) => (
                    <MessageRow
                      key={m.id}
                      m={m}
                      now={now}
                      busy={busy}
                      selected={selected.has(m.id)}
                      onSelect={toggleSel}
                      onOpenLead={openLead}
                      onEdit={setEditing}
                      onApprove={(x) => approve([x.id])}
                      onSend={doSend}
                      onCancel={(x) => cancel([x.id])}
                      onRequeue={requeue}
                      onDelete={(x) => remove([x])}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          {items.length > 0 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-fg-subtle">
              <span className="num">
                Showing {fmtNum(items.length)} of {fmtNum(total)}
              </span>
              {total > items.length && (
                <Button size="xs" variant="ghost" onClick={() => setLimit((l) => l + LIMIT)} loading={loading}>
                  Load more
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {editing && <EditMessageDialog message={editing} onClose={() => setEditing(null)} onSaved={refreshAll} />}
    </div>
  );
}
