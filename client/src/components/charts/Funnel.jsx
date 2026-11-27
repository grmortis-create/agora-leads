// Pipeline funnel: one bar per stage in pipeline order. One series -> one hue (chart slot 1);
// stage identity comes from the always-visible label (+ the small status dot used app-wide).
// (7 stages cannot form a valid ordinal ramp: adjacent steps would blur.)
import { Link } from 'react-router-dom';
import { STATUSES } from '@shared/constants.js';
import { fmtNum } from '@/lib/format.js';

const FUNNEL_KEYS = ['new', 'qualified', 'contacted', 'replied', 'interested', 'negotiating', 'won'];

export function Funnel({ funnel = [] }) {
  const by = Object.fromEntries(funnel.map((f) => [f.status, Number(f.count) || 0]));
  const stages = FUNNEL_KEYS.map((k) => ({ ...STATUSES.find((s) => s.key === k), count: by[k] ?? 0 }));
  const max = Math.max(1, ...stages.map((s) => s.count));
  const top = stages[0]?.count || 0;
  return (
    <ol className="flex flex-col gap-1.5">
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1].count : null;
        const conv = prev ? Math.round((s.count / prev) * 100) : null;
        const pct = (s.count / max) * 100;
        const ofTop = top ? Math.round((s.count / top) * 100) : 0;
        return (
          <li key={s.key}>
            <Link
              to={`/leads?status=${s.key}`}
              title={`${s.label}: ${fmtNum(s.count)} leads reached this stage${conv != null ? ` · ${conv}% of ${stages[i - 1].label}` : ''}`}
              className="group grid grid-cols-[104px_1fr_92px] items-center gap-3 rounded-md px-1.5 py-1 outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2"
            >
              <span className="flex items-center gap-2 truncate text-[13px] text-fg">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                {s.label}
              </span>
              <span className="relative h-6">
                <span
                  className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width,filter] duration-500 ease-out group-hover:brightness-110"
                  style={{ width: `max(${pct}%, 3px)`, backgroundColor: 'var(--chart-1)' }}
                />
              </span>
              <span className="flex items-baseline justify-end gap-2">
                <span className="num text-[13px] font-semibold text-fg">{fmtNum(s.count)}</span>
                <span className="num w-10 text-right text-[11.5px] text-fg-subtle">{i === 0 ? '100%' : `${ofTop}%`}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export default Funnel;
