import { CircleAlert, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { Button } from './Button.jsx';

export function EmptyState({ icon: Icon, title, description, action, className, compact }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'gap-2 px-4 py-8' : 'gap-3 px-6 py-14', className)}>
      {Icon && (
        <div className="relative">
          <div className="absolute inset-0 rounded-2xl bg-accent-gradient opacity-20 blur-xl" />
          <span className={cn('relative grid place-items-center rounded-2xl border border-border bg-surface-2 text-fg-muted', compact ? 'h-10 w-10' : 'h-12 w-12')}>
            <Icon size={compact ? 18 : 22} strokeWidth={1.75} />
          </span>
        </div>
      )}
      <div className="max-w-sm">
        <div className={cn('font-semibold text-fg', compact ? 'text-sm' : 'text-[15px]')}>{title}</div>
        {description && <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{description}</p>}
      </div>
      {action && <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Error block for failed requests (never a white screen). */
export function ErrorState({ error, onRetry, className, compact = true, title = 'Could not load this' }) {
  return (
    <EmptyState
      compact={compact}
      className={className}
      icon={CircleAlert}
      title={title}
      description={error?.message || String(error || 'Unknown error')}
      action={onRetry && <Button size="sm" icon={RefreshCw} onClick={() => onRetry()}>Retry</Button>}
    />
  );
}

export default EmptyState;
