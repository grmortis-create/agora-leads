import { Check, Loader2, Minus } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { initials, hashHue } from '@/lib/format.js';

export function Spinner({ size = 16, className }) {
  return <Loader2 size={size} className={cn('animate-spin text-fg-subtle', className)} />;
}

export function Kbd({ children, className }) {
  return (
    <kbd className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded border border-border-strong bg-surface-2 px-1 font-sans text-[10.5px] font-medium text-fg-subtle', className)}>
      {children}
    </kbd>
  );
}

export function Avatar({ name, size = 32, className }) {
  const h = hashHue(name || '');
  return (
    <span
      className={cn('grid shrink-0 place-items-center rounded-lg font-semibold text-white', className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.36),
        background: `linear-gradient(135deg, hsl(${h} 55% 52%), hsl(${(h + 40) % 360} 60% 42%))`,
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Checkbox({ checked, indeterminate, onChange, className, label, disabled, ...rest }) {
  const box = (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : !!checked}
      aria-label={typeof label === 'string' ? label : 'Select'}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange?.(!checked, e);
      }}
      className={cn(
        'grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors duration-100 disabled:opacity-40',
        checked || indeterminate ? 'border-transparent bg-accent text-white' : 'border-border-strong bg-surface-2 hover:border-fg-subtle',
        !label && className,
      )}
      {...rest}
    >
      {indeterminate ? <Minus size={11} strokeWidth={3} /> : checked ? <Check size={11} strokeWidth={3} /> : null}
    </button>
  );
  if (!label) return box;
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-[13px] text-fg', className)} onClick={() => !disabled && onChange?.(!checked)}>
      {box}
      <span onClick={(e) => e.preventDefault()}>{label}</span>
    </label>
  );
}

/** Thin horizontal meter. value 0..max. Track is a light step of the same hue. */
export function ProgressBar({ value = 0, max = 100, color, className, height = 6, indeterminate }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const c = color || 'var(--accent)';
  return (
    <div
      className={cn('relative w-full overflow-hidden rounded-full', className)}
      style={{ height, backgroundColor: `color-mix(in srgb, ${c} 16%, transparent)` }}
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {indeterminate ? (
        <div className="absolute inset-y-0 w-1/3 animate-[shimmer_1.2s_linear_infinite] rounded-full" style={{ backgroundColor: c, left: '33%', opacity: 0.8 }} />
      ) : (
        <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${pct}%`, backgroundColor: c }} />
      )}
    </div>
  );
}

export function scoreColor(v) {
  if (v >= 75) return '#22c55e';
  if (v >= 50) return '#f59e0b';
  if (v >= 25) return '#f97316';
  return '#94a3b8';
}

/** Opportunity score ring 0..100. */
export function ScoreRing({ value = 0, size = 44, stroke = 4, className, label = true }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = scoreColor(v);
  return (
    <div className={cn('relative grid shrink-0 place-items-center', className)} style={{ width: size, height: size }} title={`Opportunity score ${v}/100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity="0.16" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={{ transition: 'stroke-dashoffset 600ms ease-out' }}
        />
      </svg>
      {label && (
        <span className="absolute font-semibold text-fg" style={{ fontSize: Math.max(10, size * 0.3) }}>
          {Math.round(v)}
        </span>
      )}
    </div>
  );
}

/** Compact score bar for tables. */
export function ScoreBar({ value = 0, className }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <ProgressBar value={v} color={scoreColor(v)} height={5} className="w-14" />
      <span className="num w-6 text-right text-xs font-medium text-fg-muted">{Math.round(v)}</span>
    </div>
  );
}

/** Multi-select chips. options: [{ value, label, color? }] */
export function ChipSelect({ options, value = [], onChange, className, size = 'md', max }) {
  const set = new Set(value);
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((o) => {
        const on = set.has(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const next = new Set(set);
              if (on) next.delete(o.value);
              else {
                if (max && next.size >= max) return;
                next.add(o.value);
              }
              onChange([...next]);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors duration-150',
              size === 'sm' ? 'h-6 px-2 text-[11.5px]' : 'h-7 px-2.5 text-[12.5px]',
              on ? 'border-accent/45 bg-accent-soft text-fg' : 'border-border bg-surface-2 text-fg-muted hover:border-border-strong hover:text-fg',
            )}
          >
            {o.color && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: o.color }} />}
            {on && !o.color && <Check size={12} strokeWidth={2.5} className="text-accent" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function PageHeader({ title, description, actions, icon: Icon, className, children }) {
  return (
    <div className={cn('mb-6 flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-fg-muted shadow-[var(--shadow-card)]">
            <Icon size={19} strokeWidth={1.8} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-fg">{title}</h1>
          {description && <p className="mt-0.5 text-[13.5px] text-fg-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      {children}
    </div>
  );
}

/** Small "label: value" stat used inside cards. */
export function Stat({ label, value, sub, className }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className="mt-0.5 text-[15px] font-semibold text-fg">{value}</div>
      {sub && <div className="text-xs text-fg-subtle">{sub}</div>}
    </div>
  );
}

/** Coloured dot for severity. */
export function SeverityDot({ severity }) {
  const c = severity === 'high' ? '#ef4444' : severity === 'medium' ? '#f59e0b' : severity === 'low' ? '#38bdf8' : '#94a3b8';
  return <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c, boxShadow: `0 0 0 3px color-mix(in srgb, ${c} 18%, transparent)` }} />;
}
