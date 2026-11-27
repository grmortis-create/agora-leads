import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { SquareKanban, Search, Radar, RefreshCw } from 'lucide-react';
import { STATUSES, CATEGORIES } from '@shared/constants.js';
import { qs } from '@/lib/api.js';
import { useApi, useDebounced, useNow } from '@/lib/hooks.js';
import { useLeadsChanged } from '@/lib/events.jsx';
import { useLeadActions } from '@/lib/leads.js';
import { useLeadDrawer } from '@/lib/drawer.js';
import { fmtEur, fmtEurCompact, fmtNum } from '@/lib/format.js';
import { Button, Input, Select, PageHeader, ErrorState, EmptyState, Skeleton } from '@/components/ui/index.js';
import { PipelineColumn } from '@/components/pipeline/PipelineColumn.jsx';

const LIMIT = 500;

export default function Pipeline() {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const dq = useDebounced(q, 250);
  const path = `/leads${qs({ q: dq, category, limit: LIMIT, sort: 'pipeline' })}`;
  const { data, error, loading, loaded, refetch, setData } = useApi(path);
  const { patch } = useLeadActions();
  const { openLead } = useLeadDrawer();
  const dragging = useRef(false);
  const pending = useRef(0);
  const [dragId, setDragId] = useState(null);
  const now = useNow(60000);

  useLeadsChanged(() => {
    if (dragging.current || pending.current > 0) return;
    refetch();
  });

  const { data: facets } = useApi('/leads/facets');
  const categoryOptions = useMemo(() => {
    const known = new Map(CATEGORIES.map((c) => [c.key, c.label]));
    const list = facets?.categories?.length
      ? facets.categories.map((c) => ({ value: c.value, label: `${known.get(c.value) || c.value} (${c.count})` }))
      : CATEGORIES.map((c) => ({ value: c.key, label: c.label }));
    return list;
  }, [facets]);

  const items = useMemo(() => data?.items || [], [data]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const total = data?.total ?? items.length;

  const columns = useMemo(() => {
    const by = Object.fromEntries(STATUSES.map((s) => [s.key, []]));
    for (const l of items) (by[l.status] || by.new).push(l);
    return STATUSES.map((s) => ({
      status: s,
      leads: by[s.key],
      value: by[s.key].reduce((a, l) => a + (Number(l.deal_value) || 0), 0),
    }));
  }, [items]);

  const openValue = columns.filter((c) => !['won', 'lost'].includes(c.status.key)).reduce((a, c) => a + c.value, 0);
  const wonValue = columns.find((c) => c.status.key === 'won')?.value || 0;

  const move = async (id, status) => {
    const lead = itemsRef.current.find((l) => l.id === id);
    if (!lead || lead.status === status) return;
    const prev = lead.status;
    setData((d) => (d ? { ...d, items: d.items.map((l) => (l.id === id ? { ...l, status, updated_at: new Date().toISOString() } : l)) } : d));
    pending.current += 1;
    try {
      const updated = await patch(id, { status });
      if (updated) setData((d) => (d ? { ...d, items: d.items.map((l) => (l.id === id ? { ...l, ...updated } : l)) } : d));
      const label = STATUSES.find((s) => s.key === status)?.label;
      toast.success(`${lead.name} → ${label}`, {
        action: {
          label: 'Undo',
          onClick: () => move(id, prev),
        },
      });
    } catch (e) {
      setData((d) => (d ? { ...d, items: d.items.map((l) => (l.id === id ? { ...l, status: prev } : l)) } : d));
      toast.error(`Could not move ${lead.name}: ${e.message}`);
    } finally {
      pending.current -= 1;
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem-3rem)] min-h-[520px] flex-col">
      <PageHeader
        icon={SquareKanban}
        title="Pipeline"
        description={
          loaded && !error ? (
            <span className="num">
              {fmtNum(items.length)} leads · {fmtEur(openValue)} open · {fmtEur(wonValue)} won
              {total > items.length && <span className="text-fg-subtle"> · showing {fmtNum(items.length)} of {fmtNum(total)} (most recently updated)</span>}
            </span>
          ) : (
            'Drag cards between stages to update their status'
          )
        }
        className="mb-4"
        actions={
          <>
            <Input icon={Search} size="sm" placeholder="Search name, city…" value={q} onChange={(e) => setQ(e.target.value)} className="w-60" />
            <Select size="sm" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="All categories" options={categoryOptions} className="w-52" />
            <Button size="icon" variant="ghost" icon={RefreshCw} onClick={() => refetch()} aria-label="Refresh" />
          </>
        }
      />

      {error && !data ? (
        <div className="card">
          <ErrorState error={error} onRetry={() => refetch()} title="Could not load the pipeline" />
        </div>
      ) : loading && !data ? (
        <div className="flex flex-1 gap-3 overflow-hidden">
          {STATUSES.map((s) => (
            <div key={s.key} className="flex w-[272px] shrink-0 flex-col gap-2 rounded-xl border border-border bg-surface/50 p-2.5">
              <Skeleton className="h-6 w-2/3" />
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-lg" />
              ))}
            </div>
          ))}
        </div>
      ) : items.length === 0 && !dq && !category ? (
        <div className="card">
          <EmptyState
            icon={SquareKanban}
            title="Your pipeline is empty"
            description="Find businesses without a website, import them as leads, and they will show up here as cards you can drag from stage to stage."
            action={
              <Button as={Link} to="/finder" variant="primary" icon={Radar}>
                Find businesses
              </Button>
            }
          />
        </div>
      ) : (
        <div className="-mx-6 flex min-h-0 flex-1 gap-3 overflow-x-auto px-6 pb-2">
          {columns.map((c) => (
            <PipelineColumn
              key={c.status.key}
              status={c.status}
              leads={c.leads}
              value={c.value}
              now={now}
              dragId={dragId}
              onOpen={openLead}
              onDragStart={(id) => {
                dragging.current = true;
                setDragId(id);
              }}
              onDragEnd={() => {
                dragging.current = false;
                setDragId(null);
              }}
              onDrop={(id) => move(id, c.status.key)}
              valueLabel={fmtEurCompact(c.value)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
