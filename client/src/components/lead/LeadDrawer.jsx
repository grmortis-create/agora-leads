// The lead drawer: everything about one lead, openable from anywhere via ?lead=<id>.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { LayoutGrid, PenLine, History, ScanSearch, Ban, ArrowRight, Sparkles } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useEvent } from '@/lib/events.jsx';
import { useLeadActions } from '@/lib/leads.js';
import { useLeadDrawer } from '@/lib/drawer.js';
import { leadChannels } from '@/lib/links.js';
import { Drawer, Tabs, Skeleton, ErrorState, Button, useConfirm } from '@/components/ui/index.js';
import { LeadHeader } from './LeadHeader.jsx';
import { ContactCard } from './ContactCard.jsx';
import { DealPanel } from './DealPanel.jsx';
import { AuditPanel, AuditSummary } from './AuditPanel.jsx';
import { Composer } from './Composer.jsx';
import { Timeline } from './Timeline.jsx';

const TAB_ALIASES = { compose: 'compose', composer: 'compose', pitch: 'compose', timeline: 'timeline', history: 'timeline', audit: 'website', website: 'website', overview: 'overview' };

function DrawerSkeleton() {
  return (
    <div className="space-y-4 p-5">
      <div className="flex items-start gap-3.5">
        <Skeleton className="h-[52px] w-[52px] rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-3.5 w-1/3" />
          <div className="flex gap-1.5 pt-1">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      </div>
      <div className="flex gap-1.5">
        {[64, 72, 60, 52, 64].map((w, i) => (
          <Skeleton key={i} className="h-7 rounded-lg" style={{ width: w }} />
        ))}
      </div>
      <Skeleton className="h-10 w-full" />
      {[220, 180, 120].map((h, i) => (
        <Skeleton key={i} className="w-full rounded-xl" style={{ height: h }} />
      ))}
    </div>
  );
}

export default function LeadDrawer({ leadId, onClose }) {
  const { tab: tabParam } = useLeadDrawer();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyStatus, setBusyStatus] = useState(false);
  const [tab, setTab] = useState(TAB_ALIASES[tabParam] || 'overview');
  const actions = useLeadActions();
  const confirm = useConfirm();
  const reqId = useRef(0);
  const reloadTimer = useRef(null);
  const bodyRef = useRef(null);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const my = ++reqId.current;
      if (!silent) setLoading(true);
      try {
        const r = await api.get(`/leads/${leadId}`);
        if (my !== reqId.current) return;
        setData({ lead: r?.lead || r, activities: r?.activities || [], messages: r?.messages || [] });
        setError(null);
      } catch (e) {
        if (my !== reqId.current) return;
        if (!silent) setError(e);
        else toast.error(e.message);
      } finally {
        if (my === reqId.current) setLoading(false);
      }
    },
    [leadId],
  );

  useEffect(() => {
    setData(null);
    setError(null);
    load();
  }, [load]);

  useEffect(() => {
    if (tabParam && TAB_ALIASES[tabParam]) setTab(TAB_ALIASES[tabParam]);
  }, [tabParam]);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  const softReload = useCallback(() => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => load({ silent: true }), 350);
  }, [load]);
  useEffect(() => () => clearTimeout(reloadTimer.current), []);

  // Live updates from the server (ignore our own local broadcasts).
  useEvent('lead', (d) => {
    if (!d || Number(d.id) !== Number(leadId) || d.local) return;
    if (d.action === 'deleted') {
      toast.info('This lead was deleted');
      onClose();
      return;
    }
    softReload();
  });
  useEvent(['message', 'reply'], (d) => {
    if (d && Number(d.lead_id) === Number(leadId)) softReload();
  });

  const mergeLead = useCallback((lead) => {
    if (!lead) return;
    setData((d) => (d ? { ...d, lead: { ...d.lead, ...lead } } : d));
  }, []);

  const onPatch = useCallback(
    async (body) => {
      const isStatus = 'status' in body || 'do_not_contact' in body;
      if (isStatus) setBusyStatus(true);
      // optimistic
      setData((d) => (d ? { ...d, lead: { ...d.lead, ...body } } : d));
      try {
        const lead = await actions.patch(leadId, body);
        mergeLead(lead);
        if (isStatus) softReload();
        return lead;
      } catch (e) {
        toast.error(e.message);
        load({ silent: true });
        throw e;
      } finally {
        if (isStatus) setBusyStatus(false);
      }
    },
    [actions, leadId, mergeLead, softReload, load],
  );

  const onAddActivity = useCallback(
    async (body) => {
      try {
        const r = await actions.addActivity(leadId, body);
        if (r?.lead) mergeLead(r.lead);
        if (r?.activity) setData((d) => (d ? { ...d, activities: [r.activity, ...d.activities] } : d));
        softReload();
        return r;
      } catch (e) {
        toast.error(e.message);
        throw e;
      }
    },
    [actions, leadId, mergeLead, softReload],
  );

  const toggleDnc = async () => {
    const lead = data?.lead;
    if (!lead) return;
    if (!lead.do_not_contact) {
      const ok = await confirm({
        title: `Do not contact ${lead.name}?`,
        danger: true,
        confirmText: 'Do not contact',
        body: 'Queued messages to this lead are cancelled and their e-mail / phone / handles go on the suppression list, so future searches skip them.',
      });
      if (!ok) return;
    }
    try {
      await onPatch({ do_not_contact: !lead.do_not_contact });
      toast.success(lead.do_not_contact ? 'Contact allowed again' : 'Marked as do not contact');
    } catch { /* toasted */ }
  };

  const onDelete = async () => {
    const lead = data?.lead;
    if (!lead) return;
    const ok = await confirm({
      title: `Delete ${lead.name}?`,
      danger: true,
      confirmText: 'Delete lead',
      body: 'The lead, its timeline and its outbox messages are removed. This cannot be undone.',
    });
    if (!ok) return;
    try {
      await actions.remove(lead.id);
      toast.success('Lead deleted');
      onClose();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const lead = data?.lead;
  const timelineCount = (data?.activities?.length || 0) + (data?.messages?.length || 0);
  const canPitch = lead && !lead.do_not_contact && leadChannels(lead).length > 0;

  return (
    <Drawer open onClose={onClose} width={620} label={lead ? `Lead ${lead.name}` : 'Lead'}>
      {!data && loading ? (
        <DrawerSkeleton />
      ) : error && !data ? (
        <div className="flex h-full flex-col">
          <div className="flex justify-end p-3">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
          <ErrorState error={error} onRetry={() => load()} title="Could not load this lead" className="flex-1" />
        </div>
      ) : lead ? (
        <>
          <div className="shrink-0 border-b border-border bg-bg/95 backdrop-blur">
            <LeadHeader lead={lead} onPatch={(b) => onPatch(b).catch(() => {})} onClose={onClose} onToggleDnc={toggleDnc} onDelete={onDelete} busyStatus={busyStatus} />
            <Tabs
              className="border-b-0 px-3"
              value={tab}
              onChange={setTab}
              tabs={[
                { key: 'overview', label: 'Overview', icon: LayoutGrid },
                { key: 'compose', label: 'Compose', icon: PenLine },
                { key: 'timeline', label: 'Timeline', icon: History, count: timelineCount || undefined },
                { key: 'website', label: 'Website', icon: ScanSearch, count: lead.audit?.findings?.length || undefined },
              ]}
            />
          </div>

          <div ref={bodyRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {lead.do_not_contact && (
              <div className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/8 px-4 py-2.5 text-[13px] text-red-600 dark:text-red-400">
                <Ban size={15} className="shrink-0" />
                <span className="flex-1">Do not contact: no messages will be sent to this lead.</span>
                <Button size="xs" variant="ghost" onClick={toggleDnc}>
                  Allow again
                </Button>
              </div>
            )}

            {tab === 'overview' && (
              <>
                {canPitch && ['new', 'qualified'].includes(lead.status) && (
                  <button
                    onClick={() => setTab('compose')}
                    className="group flex w-full items-center gap-3 rounded-xl border border-accent/25 bg-accent-soft px-4 py-3 text-left transition-colors hover:border-accent/45"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-gradient text-white">
                      <Sparkles size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-fg">Ready to reach out?</span>
                      <span className="block truncate text-xs text-fg-muted">Write a personalised pitch with AI in a few seconds.</span>
                    </span>
                    <ArrowRight size={16} className="text-fg-subtle transition-transform group-hover:translate-x-0.5" />
                  </button>
                )}
                <ContactCard lead={lead} onPatch={onPatch} onReload={() => load({ silent: true })} />
                <DealPanel lead={lead} onPatch={onPatch} />
                <AuditSummary lead={lead} onOpen={() => setTab('website')} />
              </>
            )}

            {/* Kept mounted so a generated draft survives tab switches. */}
            <div className={tab === 'compose' ? undefined : 'hidden'}>
              <Composer lead={lead} onPatch={onPatch} onAddActivity={onAddActivity} onChanged={() => load({ silent: true })} />
            </div>

            {tab === 'timeline' && (
              <Timeline
                lead={lead}
                activities={data.activities}
                messages={data.messages}
                onAddActivity={onAddActivity}
                onChanged={() => load({ silent: true })}
              />
            )}

            {tab === 'website' && <AuditPanel lead={lead} onLead={(l) => (mergeLead(l), softReload())} />}
          </div>
        </>
      ) : (
        <ErrorState error={new Error('Lead not found')} onRetry={() => load()} />
      )}
    </Drawer>
  );
}
