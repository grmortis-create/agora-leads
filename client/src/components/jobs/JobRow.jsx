import { useEffect, useState } from 'react';
import { ChevronDown, Ban, Trash2, Radar, Sparkles, ScanSearch, UserSearch, Wand2, Cpu, Upload, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api.js';
import { cn } from '@/lib/cn.js';
import { fmtDateTime, fmtNum, timeAgo, toDate } from '@/lib/format.js';
import { JobLogView, JobProgress, JobStatusBadge } from '@/components/JobLog.jsx';
import { Button, Badge, Spinner } from '@/components/ui/index.js';

const ACTIVE = ['queued', 'running'];

export function jobIcon(type = '') {
  const t = String(type).toLowerCase();
  if (t.includes('find') || t.includes('search')) return Radar;
  if (t.includes('audit')) return ScanSearch;
  if (t.includes('enrich') || t.includes('contact')) return UserSearch;
  if (t.includes('pitch')) return Wand2;
  if (t.includes('research') || t.includes('ai')) return Sparkles;
  if (t.includes('import')) return Upload;
  if (t.includes('mail') || t.includes('send') || t.includes('reply')) return Mail;
  return Cpu;
}

export function fmtDuration(sec) {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return '—';
  if (sec < 1) return '<1s';
  if (sec < 60) return `${Math.round(sec)}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;
  return `${Math.floor(sec / 3600)}h ${Math.round((sec % 3600) / 60)}m`;
}

function ResultSummary({ result }) {
  if (result == null) return null;
  if (typeof result !== 'object') return <pre className="whitespace-pre-wrap text-[12px] text-fg-muted">{String(result)}</pre>;
  const chips = [];
  if (Array.isArray(result.results)) chips.push(`${fmtNum(result.results.length)} results`);
  if (result.stats && typeof result.stats === 'object') for (const [k, v] of Object.entries(result.stats)) chips.push(`${k.replace(/_/g, ' ')}: ${fmtNum(v)}`);
  if (Array.isArray(result.found)) chips.push(`${result.found.length} contacts found`);
  if (Array.isArray(result.filled) && result.filled.length) chips.push(`filled: ${result.filled.join(', ')}`);
  for (const k of ['created', 'affected', 'duplicates', 'suppressed', 'skipped', 'count']) if (typeof result[k] === 'number') chips.push(`${k}: ${fmtNum(result[k])}`);
  return (
    <div className="space-y-2">
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Badge key={c} size="sm">
              {c}
            </Badge>
          ))}
        </div>
      )}
      {typeof result.text === 'string' && (
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-surface-2/60 p-3 font-mono text-[12px] leading-relaxed text-fg">{result.text}</pre>
      )}
      {!chips.length && typeof result.text !== 'string' && (
        <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-surface-2/60 p-3 font-mono text-[11.5px] text-fg-muted">{JSON.stringify(result, null, 2).slice(0, 4000)}</pre>
      )}
    </div>
  );
}

function Params({ params }) {
  if (!params || typeof params !== 'object') return null;
  const entries = Object.entries(params).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length) && typeof v !== 'object');
  const arrays = Object.entries(params).filter(([, v]) => Array.isArray(v) && v.length && v.length <= 20);
  if (!entries.length && !arrays.length) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
      {[...entries, ...arrays.map(([k, v]) => [k, v.join(', ')])].map(([k, v]) => (
        <span key={k} className="text-fg-subtle">
          {k.replace(/_/g, ' ')}: <span className="text-fg-muted">{String(v)}</span>
        </span>
      ))}
    </div>
  );
}

export function JobRow({ job, now, onDelete }) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const active = ACTIVE.includes(job.status);
  const Icon = jobIcon(job.type);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoadingFull(true);
    api
      .get(`/jobs/${job.id}`)
      .then((j) => alive && setFull(j))
      .catch(() => {})
      .finally(() => alive && setLoadingFull(false));
    return () => {
      alive = false;
    };
    // Refetch when the job finishes so the result appears.
  }, [open, job.id, active]);

  const start = toDate(job.created_at);
  const end = toDate(job.finished_at);
  const dur = start ? ((end ? end.getTime() : active ? now : start.getTime()) - start.getTime()) / 1000 : null;
  const log = (job.log?.length || 0) >= (full?.log?.length || 0) ? job.log : full?.log;

  const cancel = async (e) => {
    e.stopPropagation();
    setCancelling(true);
    try {
      await api.post(`/jobs/${job.id}/cancel`);
      toast.success('Cancel requested');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="border-b border-border last:border-b-0">
      <div
        className="grid cursor-pointer grid-cols-[minmax(240px,2fr)_110px_minmax(160px,1.2fr)_130px_80px_100px] items-center gap-4 px-4 py-3 hover:bg-surface-2/50"
        onClick={() => setOpen((o) => !o)}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'grid h-8 w-8 shrink-0 place-items-center rounded-lg border',
              active ? 'border-sky-500/30 bg-sky-500/10 text-sky-500' : 'border-border bg-surface-2 text-fg-muted',
            )}
          >
            <Icon size={15} />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-medium text-fg">{job.title || job.type}</div>
            <div className="truncate text-[11.5px] text-fg-subtle">
              #{job.id} · {job.type}
              {job.error && <span className="text-danger"> · {job.error}</span>}
            </div>
          </div>
        </div>
        <div>
          <JobStatusBadge status={job.status} size="sm" />
        </div>
        <JobProgress job={job} height={5} />
        <div className="text-right">
          <div className="num text-[12.5px] text-fg-muted" title={fmtDateTime(job.created_at)}>
            {timeAgo(job.created_at, now)}
          </div>
          {end && <div className="text-[11px] text-fg-subtle">finished {fmtDateTime(end)}</div>}
        </div>
        <div className="num text-right text-[12.5px] text-fg-muted">{fmtDuration(dur)}</div>
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {active && (
            <Button size="xs" variant="danger" icon={Ban} onClick={cancel} loading={cancelling}>
              Cancel
            </Button>
          )}
          {!active && onDelete && (
            <button
              onClick={() => onDelete(job)}
              className="grid h-7 w-7 place-items-center rounded-md text-fg-subtle hover:bg-red-500/10 hover:text-red-500"
              aria-label="Delete job"
              title="Delete this job and its saved results"
            >
              <Trash2 size={14} />
            </button>
          )}
          <button onClick={() => setOpen((o) => !o)} className="grid h-7 w-7 place-items-center rounded-md text-fg-subtle hover:bg-surface-3 hover:text-fg" aria-label="Toggle details">
            <ChevronDown size={15} className={cn('transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>
      {open && (
        <div className="animate-fade-in space-y-3 px-4 pb-4 pl-[60px]">
          <Params params={full?.params || job.params} />
          <JobLogView log={log || []} maxHeight={360} autoScroll={active} />
          {loadingFull && !full ? (
            <Spinner />
          ) : full?.result != null ? (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">Result</div>
              <ResultSummary result={full.result} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default JobRow;
