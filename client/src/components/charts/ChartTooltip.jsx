// Recharts tooltip in the app style: values lead (strong), series names follow; line keys, not boxes.
export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter = (v) => v, extra }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border border-border bg-elevated px-3 py-2 text-xs shadow-[var(--shadow-pop)]">
      <div className="mb-1.5 font-medium text-fg-muted">{labelFormatter ? labelFormatter(label) : label}</div>
      <div className="flex flex-col gap-1">
        {payload.map((p) => (
          <div key={p.dataKey} className="flex items-center gap-2">
            <span className="h-[2px] w-3 shrink-0 rounded-full" style={{ backgroundColor: p.color || p.stroke || p.fill }} />
            <span className="num text-[13px] font-semibold text-fg">{valueFormatter(p.value, p)}</span>
            <span className="text-fg-subtle">{p.name}</span>
          </div>
        ))}
        {extra && extra(payload)}
      </div>
    </div>
  );
}

/** Legend row (mirror the marks: rect for bars, line for lines). */
export function ChartLegend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.kind === 'line' ? (
            <span className="h-[2px] w-3.5 rounded-full" style={{ backgroundColor: i.color }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: i.color }} />
          )}
          {i.label}
          {i.value != null && <span className="num font-medium text-fg">{i.value}</span>}
        </span>
      ))}
    </div>
  );
}

export default ChartTooltip;
