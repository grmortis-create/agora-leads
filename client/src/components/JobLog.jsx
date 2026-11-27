// Shared job views: status badge, progress, log. Used by Jobs, Finder, the lead drawer (enrich).
import { useEffect, useRef } from 'react';
import { CheckCircle2, XCircle, Loader2, Clock, Ban } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { fmtTime } from '@/lib/format.js';
import { Badge } from '@/components/ui/Badge.jsx';
import { ProgressBar } from '@/components/ui/Misc.jsx';

export const JOB_STATUS = {
  queued: { label: 'Queued', tone: 'neutral', icon: Clock, color: '#94a3b8' },
  running: { label: 'Running', tone: 'info', icon: Loader2, color: '#0ea5e9' },
  done: { label: 'Done', tone: 'success', icon: CheckCircle2, color: '#22c55e' },
  error: { label: 'Failed', tone: 'danger', icon: XCircle, color: '#ef4444' },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: Ban, color: '#94a3b8' },
};

export function JobStatusBadge({ status, size }) {
  const s = JOB_STATUS[status] || JOB_STATUS.queued;
  return (
    <Badge tone={s.tone} size={size}>
      <s.icon size={12} className={cn(status === 'running' && 'animate-spin')} />
      {s.label}
    </Badge>
  );
}

export function JobProgress({ job, className, height = 6 }) {
  if (!job) return null;
  const s = JOB_STATUS[job.status] || JOB_STATUS.queued;
  const hasTotal = job.total > 0;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <ProgressBar
        value={hasTotal ? job.progress || 0 : job.status === 'done' ? 1 : 0}
        max={hasTotal ? job.total : 1}
        color={s.color}
        height={height}
        indeterminate={!hasTotal && job.status === 'running'}
        className="flex-1"
      />
      {hasTotal && (
        <span className="num shrink-0 text-xs text-fg-subtle">
          {job.progress || 0}/{job.total}
        </span>
      )}
    </div>
  );
}

const LEVEL_CLS = {
  info: 'text-fg-muted',
  warn: 'text-amber-600 dark:text-amber-400',
  error: 'text-red-600 dark:text-red-400',
  ai: 'text-violet-700 dark:text-violet-300',
};

/** Log lines; `ai` level is shown in a monospace block. Auto-scrolls to the end. */
export function JobLogView({ log = [], className, maxHeight = 260, autoScroll = true }) {
  const ref = useRef(null);
  useEffect(() => {
    if (autoScroll && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log?.length, autoScroll]);
  if (!log?.length) return <div className={cn('px-3 py-4 text-xs text-fg-subtle', className)}>No log lines yet.</div>;
  return (
    <div ref={ref} className={cn('overflow-y-auto rounded-lg border border-border bg-surface-2/60 p-2 text-[12px] leading-relaxed', className)} style={{ maxHeight }}>
      {log.map((l, i) =>
        l.level === 'ai' ? (
          <pre key={i} className="my-1 whitespace-pre-wrap break-words rounded-md border border-violet-500/20 bg-violet-500/5 px-2.5 py-1.5 font-mono text-[11.5px] text-violet-800 dark:text-violet-200">
            {l.msg}
          </pre>
        ) : (
          <div key={i} className="flex gap-2 px-1">
            <span className="num shrink-0 text-fg-subtle">{l.t ? fmtTime(l.t) : ''}</span>
            <span className={cn('min-w-0 break-words', LEVEL_CLS[l.level] || LEVEL_CLS.info)}>{l.msg}</span>
          </div>
        ),
      )}
    </div>
  );
}

/** Compact live card: title + status + progress + optional log. */
export function JobCard({ job, showLog = true, className, actions }) {
  if (!job) return null;
  return (
    <div className={cn('rounded-xl border border-border bg-surface p-4', className)}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-fg">{job.title || job.type}</div>
          {job.error && <div className="mt-0.5 text-xs text-danger">{job.error}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <JobStatusBadge status={job.status} size="sm" />
        </div>
      </div>
      <JobProgress job={job} />
      {showLog && <JobLogView log={job.log} className="mt-3" maxHeight={200} />}
    </div>
  );
}
