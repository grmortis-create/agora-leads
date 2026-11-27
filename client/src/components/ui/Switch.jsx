import { cn } from '@/lib/cn.js';

const DIMS = {
  sm: { w: 'h-4 w-7', k: 'h-3 w-3', on: 'translate-x-3' },
  md: { w: 'h-5 w-9', k: 'h-4 w-4', on: 'translate-x-4' },
  lg: { w: 'h-7 w-12', k: 'h-6 w-6', on: 'translate-x-5' },
};

export function Switch({ checked, onChange, disabled, size = 'md', className, label, description, id, tone = 'accent' }) {
  const d = DIMS[size] || DIMS.md;
  const onBg = tone === 'success' ? 'bg-emerald-500' : 'bg-accent-gradient';
  const sw = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={!!checked}
      aria-label={typeof label === 'string' ? label : undefined}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onChange?.(!checked);
      }}
      className={cn(
        'relative inline-flex shrink-0 items-center rounded-full border p-px transition-colors duration-200 disabled:opacity-50',
        d.w,
        checked ? cn(onBg, 'border-transparent') : 'border-border-strong bg-surface-3',
        !label && className,
      )}
    >
      <span className={cn('rounded-full bg-white shadow-sm transition-transform duration-200', d.k, checked ? d.on : 'translate-x-0')} />
    </button>
  );
  if (!label) return sw;
  return (
    <div className={cn('flex items-start justify-between gap-4', disabled && 'opacity-60', className)}>
      <div className="min-w-0 cursor-pointer" onClick={() => !disabled && onChange?.(!checked)}>
        <div className="text-sm font-medium text-fg">{label}</div>
        {description && <div className="mt-0.5 text-xs leading-relaxed text-fg-subtle">{description}</div>}
      </div>
      {sw}
    </div>
  );
}

export default Switch;
