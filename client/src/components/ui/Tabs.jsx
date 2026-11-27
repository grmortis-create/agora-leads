import { cn } from '@/lib/cn.js';

/**
 * tabs: [{ key, label, icon?, count?, disabled? }]
 * variant: 'underline' (page sections) | 'pill' (filters) | 'segment' (small toggles)
 */
export function Tabs({ tabs, value, onChange, variant = 'underline', className, size = 'md' }) {
  if (variant === 'segment') {
    return (
      <div role="tablist" className={cn('inline-flex items-center rounded-lg border border-border bg-surface-2 p-0.5', className)}>
        {tabs.map((t) => {
          const active = t.key === value;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              disabled={t.disabled}
              onClick={() => onChange(t.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 font-medium transition-colors duration-150 disabled:opacity-40',
                size === 'sm' ? 'h-6 text-xs' : 'h-7 text-[13px]',
                active ? 'bg-surface text-fg shadow-sm ring-1 ring-border' : 'text-fg-muted hover:text-fg',
              )}
            >
              {t.icon && <t.icon size={13} />}
              {t.label}
            </button>
          );
        })}
      </div>
    );
  }
  if (variant === 'pill') {
    return (
      <div role="tablist" className={cn('flex flex-wrap items-center gap-1.5', className)}>
        {tabs.map((t) => {
          const active = t.key === value;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              disabled={t.disabled}
              onClick={() => onChange(t.key)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors duration-150 disabled:opacity-40',
                active ? 'border-accent/40 bg-accent-soft text-fg' : 'border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg',
              )}
            >
              {t.icon && <t.icon size={14} />}
              {t.label}
              {t.count != null && <span className={cn('num rounded-md px-1.5 text-[11px]', active ? 'bg-accent/20' : 'bg-surface-2 text-fg-subtle')}>{t.count}</span>}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div role="tablist" className={cn('flex items-center gap-1 border-b border-border', className)}>
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            disabled={t.disabled}
            onClick={() => onChange(t.key)}
            className={cn(
              'relative -mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3 text-[13.5px] font-medium transition-colors duration-150 disabled:opacity-40',
              active ? 'border-accent text-fg' : 'border-transparent text-fg-muted hover:text-fg',
            )}
          >
            {t.icon && <t.icon size={15} />}
            {t.label}
            {t.count != null && (
              <span className={cn('num rounded-full px-1.5 py-px text-[11px]', active ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-fg-subtle')}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
