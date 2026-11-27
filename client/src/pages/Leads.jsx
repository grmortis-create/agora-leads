import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Users, Download, UserPlus, Radar, ChevronLeft, ChevronRight, FileSpreadsheet, SearchX } from 'lucide-react';
import { qs } from '@/lib/api.js';
import { useApi } from '@/lib/hooks.js';
import { useLeadsChanged } from '@/lib/events.jsx';
import { useLeadDrawer } from '@/lib/drawer.js';
import { useJob } from '@/lib/status.jsx';
import { fmtNum } from '@/lib/format.js';
import { Card, PageHeader, Button, Select, EmptyState, ErrorState } from '@/components/ui/index.js';
import { LeadFilterBar, StatusTabs, ActiveFilters } from '@/components/leads/LeadFilters.jsx';
import { LeadsTable } from '@/components/leads/LeadsTable.jsx';
import { BulkBar } from '@/components/leads/BulkBar.jsx';
import { PitchDialog } from '@/components/leads/PitchDialog.jsx';

const DEFAULT_SORT = '-score';
const SORTS = [
  { value: '-score', label: 'Score: high → low' },
  { value: 'score', label: 'Score: low → high' },
  { value: 'name', label: 'Name A → Z' },
  { value: '-created_at', label: 'Newest first' },
  { value: 'created_at', label: 'Oldest first' },
  { value: '-last_contact_at', label: 'Recently contacted' },
  { value: '-updated_at', label: 'Recently updated' },
];
const LIMITS = [25, 50, 100].map((n) => ({ value: String(n), label: `${n} / page` }));
const FILTER_KEYS = ['q', 'status', 'website_status', 'source', 'category', 'city', 'has', 'min_score', 'tag', 'dnc'];

function parse(sp) {
  const list = (k) => (sp.get(k) || '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    q: sp.get('q') || '',
    status: list('status'),
    website_status: list('website_status'),
    source: sp.get('source') || '',
    category: sp.get('category') || '',
    city: sp.get('city') || '',
    has: list('has'),
    min_score: Number(sp.get('min_score')) || '',
    tag: sp.get('tag') || '',
    dnc: sp.get('dnc') || '',
    sort: sp.get('sort') || DEFAULT_SORT,
    page: Math.max(1, Number(sp.get('page')) || 1),
    limit: Number(sp.get('limit')) || 50,
  };
}

/** Toast when a bulk pitch job finishes (survives the dialog closing). */
function PitchJobWatcher({ jobId }) {
  const navigate = useNavigate();
  useJob(jobId, {
    onDone: (job) => {
      if (job.status === 'done') {
        const r = job.result || {};
        const made = r.created ?? r.count ?? r.messages?.length;
        toast.success(made != null ? `${fmtNum(made)} pitches are ready in the Outbox` : 'Pitches are ready in the Outbox', {
          description: r.skipped ? `${r.skipped} leads skipped (no address for the channel or do-not-contact)` : undefined,
          duration: 10000,
          action: { label: 'Open Outbox', onClick: () => navigate('/outbox') },
        });
      } else if (job.status === 'error') toast.error(job.error || 'Writing pitches failed');
    },
  });
  return null;
}

export default function Leads() {
  const [sp, setSp] = useSearchParams();
  const f = useMemo(() => parse(sp), [sp]);
  const { openLead } = useLeadDrawer();
  const [selected, setSelected] = useState(() => new Set());
  const [pitchOpen, setPitchOpen] = useState(false);
  const [pitchJob, setPitchJob] = useState(null);

  /** Write filters to the URL (keeps `lead` / `tab` and any other params). */
  const set = useCallback(
    (patch) => {
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            const empty = v === undefined || v === null || v === '' || v === 0 || (Array.isArray(v) && !v.length) || (k === 'sort' && v === DEFAULT_SORT) || (k === 'page' && Number(v) === 1) || (k === 'limit' && Number(v) === 50);
            if (empty) n.delete(k);
            else n.set(k, Array.isArray(v) ? v.join(',') : String(v));
          }
          if (!('page' in patch)) n.delete('page');
          return n;
        },
        { replace: true },
      );
    },
    [setSp],
  );
  const clearAll = () => set(Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])));

  const apiQuery = qs({
    q: f.q,
    status: f.status,
    website_status: f.website_status,
    source: f.source,
    category: f.category,
    city: f.city,
    has: f.has,
    min_score: f.min_score,
    tag: f.tag,
    dnc: f.dnc,
    sort: f.sort,
    page: f.page,
    limit: f.limit,
  });
  const filterKey = qs({ ...Object.fromEntries(FILTER_KEYS.map((k) => [k, f[k]])) });
  const exportHref = `/api/leads/export.csv${filterKey}`;

  const leads = useApi(`/leads${apiQuery}`);
  const facets = useApi('/leads/facets');
  useLeadsChanged(() => {
    leads.refetch();
    facets.refetch();
  });

  useEffect(() => {
    setSelected(new Set());
  }, [filterKey]);

  const items = leads.data?.items || [];
  const total = leads.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / f.limit));
  const hasFilters = FILTER_KEYS.some((k) => (Array.isArray(f[k]) ? f[k].length : f[k]));
  const firstLoad = !leads.loaded;
  const refetching = leads.loading && leads.loaded;

  // Clamp the page if the result set shrank.
  useEffect(() => {
    if (leads.data && f.page > pages) set({ page: pages });
  }, [leads.data, f.page, pages, set]);

  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleAll = (ids, on) =>
    setSelected((s) => {
      const n = new Set(s);
      ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
      return n;
    });

  const from = total ? (f.page - 1) * f.limit + 1 : 0;
  const to = Math.min(total, f.page * f.limit);

  return (
    <div className="pb-20">
      <PageHeader
        icon={Users}
        title="Leads"
        description={leads.data ? `${fmtNum(total)} ${hasFilters ? 'matching' : 'in total'} · click a row to open it` : 'Every business you found, with status and contacts'}
        actions={
          <>
            <Button as="a" href={exportHref} download variant="secondary" icon={Download}>
              Export CSV
            </Button>
            <Button as={Link} to="/finder?source=manual" variant="secondary" icon={UserPlus}>
              Add lead
            </Button>
            <Button as={Link} to="/finder" variant="primary" icon={Radar}>
              Find businesses
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-border px-5 pb-3 pt-3">
          <StatusTabs value={f.status} onChange={(v) => set({ status: v })} facets={facets.data} />
          <div className="flex flex-wrap items-center gap-2">
            <LeadFilterBar f={f} set={set} facets={facets.data} />
            <div className="ml-auto flex items-center gap-2">
              <Select size="sm" value={f.sort} onChange={(e) => set({ sort: e.target.value })} options={SORTS} className="w-48" aria-label="Sort" />
            </div>
          </div>
          <ActiveFilters f={f} set={set} clearAll={clearAll} />
        </div>

        {leads.error && !leads.data ? (
          <ErrorState error={leads.error} onRetry={leads.refetch} title="Could not load leads" className="py-14" />
        ) : !firstLoad && total === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              title="No leads match these filters"
              description="Try removing a filter or searching for something else."
              action={<Button onClick={clearAll}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No leads yet"
              description="Search an area for businesses without a website, import a CSV, or add one by hand."
              action={
                <>
                  <Button as={Link} to="/finder" variant="primary" icon={Radar}>
                    Find businesses
                  </Button>
                  <Button as={Link} to="/finder?source=csv" icon={FileSpreadsheet}>
                    Import CSV
                  </Button>
                  <Button as={Link} to="/finder?source=manual" variant="ghost" icon={UserPlus}>
                    Add manually
                  </Button>
                </>
              }
            />
          )
        ) : (
          <>
            <LeadsTable
              items={items}
              firstLoad={firstLoad}
              refetching={refetching}
              selected={selected}
              onToggle={toggle}
              onToggleAll={toggleAll}
              sort={f.sort}
              onSort={(s) => set({ sort: s })}
              onOpen={(id) => openLead(id)}
              className="max-h-[calc(100vh-330px)] min-h-[320px]"
            />
            <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-2.5 text-[13px] text-fg-muted">
              <span className="num">
                {firstLoad ? '…' : `${fmtNum(from)}–${fmtNum(to)} of ${fmtNum(total)}`}
                {selected.size > 0 && <span className="text-fg"> · {fmtNum(selected.size)} selected</span>}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <Select size="sm" value={String(f.limit)} onChange={(e) => set({ limit: Number(e.target.value) })} options={LIMITS} className="w-28" aria-label="Rows per page" />
                <Button size="icon-sm" variant="ghost" disabled={f.page <= 1} onClick={() => set({ page: f.page - 1 })} aria-label="Previous page">
                  <ChevronLeft size={15} />
                </Button>
                <span className="num min-w-16 text-center text-xs">
                  Page {f.page} / {pages}
                </span>
                <Button size="icon-sm" variant="ghost" disabled={f.page >= pages} onClick={() => set({ page: f.page + 1 })} aria-label="Next page">
                  <ChevronRight size={15} />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <BulkBar ids={[...selected]} onClear={() => setSelected(new Set())} onPitch={() => setPitchOpen(true)} tags={facets.data?.tags || []} />
      <PitchDialog open={pitchOpen} onClose={() => setPitchOpen(false)} ids={[...selected]} onStarted={setPitchJob} />
      {pitchJob && <PitchJobWatcher key={pitchJob} jobId={pitchJob} />}
    </div>
  );
}
