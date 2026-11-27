// Sent vs replies per day. One y-axis (both are counts): sent = columns (slot 1), replies = line (slot 2).
// Different mark types give a second, non-colour encoding.
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { fmtDateShort, fmtNum } from '@/lib/format.js';
import { ChartTooltip } from './ChartTooltip.jsx';

const tickDate = (d) => {
  const dt = new Date(`${d}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export function ActivityChart({ data = [], height = 240 }) {
  const many = data.length > 45;
  return (
    <div style={{ height: height === '100%' ? undefined : height }} className={height === '100%' ? 'h-full min-h-[236px] w-full' : 'w-full'}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} barCategoryGap={many ? 1 : 3}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="date"
            tickFormatter={tickDate}
            tick={{ fill: 'var(--fg-subtle)', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--chart-axis)' }}
            minTickGap={28}
            interval="preserveStartEnd"
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: 'var(--fg-subtle)', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(v) => fmtNum(v)}
          />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)', opacity: 0.8 }}
            content={<ChartTooltip labelFormatter={(d) => fmtDateShort(`${d}T12:00:00`)} valueFormatter={(v) => fmtNum(v)} />}
          />
          <Bar dataKey="sent" name="Sent" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
          <Line
            dataKey="replies"
            name="Replies"
            type="monotone"
            stroke="var(--chart-2)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 4, fill: 'var(--chart-2)', stroke: 'var(--surface)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Table twin of the chart (accessibility / exact values). */
export function ActivityTable({ data = [] }) {
  const rows = [...data].reverse().filter((r) => r.sent || r.replies || r.leads);
  if (!rows.length) return <div className="py-10 text-center text-[13px] text-fg-subtle">No activity in this period.</div>;
  return (
    <div className="max-h-[240px] overflow-y-auto">
      <table className="w-full text-[13px]">
        <thead className="sticky top-0 bg-surface text-left text-xs text-fg-subtle">
          <tr>
            <th className="py-1.5 font-medium">Day</th>
            <th className="py-1.5 text-right font-medium">Sent</th>
            <th className="py-1.5 text-right font-medium">Replies</th>
            <th className="py-1.5 text-right font-medium">New leads</th>
          </tr>
        </thead>
        <tbody className="num">
          {rows.map((r) => (
            <tr key={r.date} className="border-t border-border">
              <td className="py-1.5 text-fg-muted">{fmtDateShort(`${r.date}T12:00:00`)}</td>
              <td className="py-1.5 text-right">{fmtNum(r.sent)}</td>
              <td className="py-1.5 text-right">{fmtNum(r.replies)}</td>
              <td className="py-1.5 text-right">{fmtNum(r.leads)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ActivityChart;
