// Horizontal bar list (HTML): label + value at the tip, one hue for one series.
// Rows are links/buttons, so every bar is also the hit target and keyboard focusable.
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn.js';
import { fmtNum } from '@/lib/format.js';

/**
 * items: [{ key, label, value, color?, to?, onClick?, hint? }]
 * color: per-row mark colour (only when colour carries identity); default = chart slot 1.
 */
export function BarList({ items = [], max, className, valueFormat = fmtNum, empty = 'No data yet', showShare, total }) {
  if (!items.length) return <div className="py-6 text-center text-[13px] text-fg-subtle">{empty}</div>;
  const m = max ?? Math.max(1, ...items.map((i) => Number(i.value) || 0));
  const sum = total ?? items.reduce((a, b) => a + (Number(b.value) || 0), 0);
  return (
    <ul className={cn('flex flex-col gap-1', className)}>
      {items.map((it) => {
        const pct = Math.max(0, Math.min(100, ((Number(it.value) || 0) / m) * 100));
        const share = sum > 0 ? Math.round(((Number(it.value) || 0) / sum) * 100) : 0;
        const inner = (
          <>
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-[13px] text-fg">
                {it.label}
                {it.hint && <span className="ml-1.5 text-[11px] text-fg-subtle">{it.hint}</span>}
              </span>
              <span className="num shrink-0 text-[13px] font-medium text-fg">{valueFormat(it.value)}</span>
              {showShare && <span className="num w-9 shrink-0 text-right text-[11.5px] text-fg-subtle">{share}%</span>}
            </div>
            <div className="mt-1 h-1.5 w-full">
              <div
                className="h-full rounded-r-[4px] transition-[width,filter] duration-500 ease-out group-hover:brightness-110"
                style={{ width: `max(${pct}%, 3px)`, backgroundColor: it.color || 'var(--chart-1)' }}
              />
            </div>
          </>
        );
        const cls = 'group block w-full rounded-md px-2 py-1.5 text-left outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2';
        const title = `${it.label}: ${valueFormat(it.value)}${sum ? ` (${share}%)` : ''}`;
        return (
          <li key={it.key ?? it.label}>
            {it.to ? (
              <Link to={it.to} className={cls} title={title}>
                {inner}
              </Link>
            ) : it.onClick ? (
              <button type="button" onClick={it.onClick} className={cls} title={title}>
                {inner}
              </button>
            ) : (
              <div className={cls} title={title}>
                {inner}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default BarList;
