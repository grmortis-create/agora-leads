// Stat tile: label · value · sub/delta · optional sparkline (de-emphasis hue, current period in accent).
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn.js';

// Draws in a 100 x height box and stretches to the width of its container.
export function Sparkline({ data = [], width = 100, height = 26, className }) {
  const vals = data.map((v) => Number(v) || 0);
  if (vals.length < 2) return null;
  const max = Math.max(1, ...vals);
  const step = width / (vals.length - 1);
  const pts = vals.map((v, i) => [i * step, height - 3 - (v / max) * (height - 6)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <div className={cn('relative w-full', className)} style={{ height }} aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <path d={`${d} L${width},${height} L0,${height} Z`} fill="var(--chart-1)" opacity="0.08" />
        <path d={d} fill="none" stroke="var(--fg-subtle)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" opacity="0.7" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--chart-1)] ring-2 ring-[var(--surface)]"
        style={{ left: `${(last[0] / width) * 100}%`, top: `${(last[1] / height) * 100}%` }}
      />
    </div>
  );
}

export function StatTile({ label, value, sub, icon: Icon, to, spark, accent, className, title }) {
  const As = to ? Link : 'div';
  return (
    <As
      to={to}
      title={title}
      className={cn(
        'card group relative flex min-w-0 flex-col gap-3 overflow-hidden p-4 transition-[border-color,transform] duration-150',
        to && 'hover:border-border-strong',
        className,
      )}
    >
      {accent && <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-accent-gradient opacity-[0.10] blur-2xl" />}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[12.5px] font-medium text-fg-muted">{label}</span>
        {Icon && <Icon size={15} className="shrink-0 text-fg-subtle transition-colors group-hover:text-fg-muted" />}
      </div>
      <div className="min-w-0">
        <div className="text-[26px] font-semibold leading-none tracking-[-0.03em] text-fg tabular-nums">{value}</div>
        {sub && <div className="mt-1.5 truncate text-xs text-fg-subtle" title={typeof sub === 'string' ? sub : undefined}>{sub}</div>}
      </div>
      {spark && <Sparkline data={spark} className="-mb-1 mt-auto" />}
    </As>
  );
}

export function StatTileSkeleton() {
  return (
    <div className="card flex flex-col gap-4 p-4">
      <div className="skeleton h-3 w-24 rounded" />
      <div className="skeleton h-7 w-20 rounded" />
    </div>
  );
}

export default StatTile;
