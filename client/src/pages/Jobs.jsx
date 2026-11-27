import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cpu, RefreshCw, Radar, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api.js';
import { useApi, useNow } from '@/lib/hooks.js';
import { useJobs, JOB_ACTIVE } from '@/lib/status.jsx';
import { Button, Tabs, PageHeader, ErrorState, EmptyState, SkeletonRows, useConfirm } from '@/components/ui/index.js';
import { JobRow } from '@/components/jobs/JobRow.jsx';

const FILTERS = {
  all: () => true,
  running: (j) => JOB_ACTIVE.includes(j.status),
  done: (j) => j.status === 'done',
  failed: (j) => j.status === 'error' || j.status === 'cancelled',
};

export default function Jobs() {
  const [filter, setFilter] = useState('all');
  const { data, error, loading, refetch } = useApi('/jobs?limit=50');
  const confirm = useConfirm();
  const [removed, setRemoved] = useState(() => new Set());
  const live = useJobs();
  const anyRunning = (live?.running?.length || 0) > 0;
  const now = useNow(anyRunning ? 1000 : 30000);

  useEffect(() => {
    live?.refresh?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const jobs = useMemo(() => {
    const fetched = Array.isArray(data) ? data : data?.items || [];
    const map = new Map();
    for (const j of fetched) map.set(j.id, j);
    for (const j of live?.jobs || []) map.set(j.id, { ...(map.get(j.id) || {}), ...j });
    for (const id of removed) map.delete(id);
    return [...map.values()].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || b.id - a.id);
  }, [data, live?.jobs, removed]);

  const removeOne = async (job) => {
    try {
      await api.del(`/jobs/${job.id}`);
      setRemoved((s) => new Set(s).add(job.id));
      toast.success('Job deleted');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const clearFinished = async () => {
    const n = jobs.filter((j) => !JOB_ACTIVE.includes(j.status)).length;
    if (!n) return;
    const ok = await confirm({
      title: `Delete ${n} finished ${n === 1 ? 'job' : 'jobs'}?`,
      body: 'This deletes the logs and the saved search results. Your leads stay as they are.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await api.post('/jobs/clear');
      setRemoved((s) => new Set([...s, ...jobs.filter((j) => !JOB_ACTIVE.includes(j.status)).map((j) => j.id)]));
      refetch();
      toast.success(`Deleted ${r?.affected ?? n} jobs`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const counts = useMemo(() => Object.fromEntries(Object.entries(FILTERS).map(([k, f]) => [k, jobs.filter(f).length])), [jobs]);
  const shown = jobs.filter(FILTERS[filter]);

  return (
    <div>
      <PageHeader
        icon={Cpu}
        title="Jobs"
        description="Background work: searches, audits, contact finding, AI pitches and research. Updates live."
        actions={
          <div className="flex items-center gap-2">
            <Button icon={Trash2} onClick={clearFinished} disabled={!jobs.some((j) => !JOB_ACTIVE.includes(j.status))}>
              Clear finished
            </Button>
            <Button icon={RefreshCw} onClick={() => { refetch(); live?.refresh?.(); }}>Refresh</Button>
          </div>
        }
      />
      <Tabs
        variant="pill"
        className="mb-4"
        value={filter}
        onChange={setFilter}
        tabs={[
          { key: 'all', label: 'All', count: counts.all },
          { key: 'running', label: 'Running', count: counts.running },
          { key: 'done', label: 'Done', count: counts.done },
          { key: 'failed', label: 'Failed', count: counts.failed },
        ]}
      />
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[920px]">
            <div className="grid grid-cols-[minmax(240px,2fr)_110px_minmax(160px,1.2fr)_130px_80px_100px] gap-4 border-b border-border bg-surface-2/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">
              <span>Job</span>
              <span>Status</span>
              <span>Progress</span>
              <span className="text-right">Started</span>
              <span className="text-right">Duration</span>
              <span />
            </div>
            {error && !data && !jobs.length ? (
              <ErrorState error={error} onRetry={() => refetch()} title="Could not load jobs" />
            ) : loading && !data && !jobs.length ? (
              <div className="p-4">
                <SkeletonRows rows={5} />
              </div>
            ) : shown.length === 0 ? (
              <EmptyState
                compact
                icon={Cpu}
                title={filter === 'all' ? 'No jobs yet' : 'Nothing here'}
                description={filter === 'all' ? 'Searches, audits, contact finding and bulk pitches run as jobs. Start a search to see one.' : 'No jobs in this group.'}
                action={
                  filter === 'all' ? (
                    <Button as={Link} to="/finder" variant="primary" size="sm" icon={Radar}>
                      Start a search
                    </Button>
                  ) : null
                }
              />
            ) : (
              shown.map((j) => <JobRow key={j.id} job={j} now={now} onDelete={removeOne} />)
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
