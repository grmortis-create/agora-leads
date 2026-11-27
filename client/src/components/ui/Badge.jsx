import { cn } from '@/lib/cn.js';
import { statusOf, websiteOf, sourceLabel } from '@/lib/format.js';
import { SourceIcon } from './BrandIcons.jsx';

const TONES = {
  neutral: 'bg-surface-2 text-fg-muted border-border',
  accent: 'bg-accent-soft text-accent border-accent/25',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
  info: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
  violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20',
};

export function Badge({ tone = 'neutral', color, dot, icon: Icon, leading, className, children, size = 'md', title }) {
  const style = color
    ? { backgroundColor: `color-mix(in srgb, ${color} 13%, transparent)`, borderColor: `color-mix(in srgb, ${color} 28%, transparent)` }
    : undefined;
  return (
    <span
      title={title}
      style={style}
      className={cn(
        'inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-medium',
        size === 'sm' ? 'h-5 px-1.5 text-[11px]' : 'h-6 px-2 text-xs',
        color ? 'text-fg' : TONES[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color || 'currentColor' }} />}
      {Icon && <Icon size={size === 'sm' ? 11 : 12} className="shrink-0" />}
      {leading}
      <span className="truncate [&>svg]:mr-1 [&>svg]:inline-block [&>svg]:align-[-2px]">{children}</span>
    </span>
  );
}

export function StatusPill({ status, size, className }) {
  const s = statusOf(status);
  return (
    <Badge color={s.color} dot size={size} className={className} title={s.hint}>
      {s.label}
    </Badge>
  );
}

export function WebsiteBadge({ status, size, className }) {
  const w = websiteOf(status);
  return (
    <Badge color={w.color} dot size={size} className={className}>
      {w.label}
    </Badge>
  );
}

export function SourceBadge({ source, size, className }) {
  return (
    <Badge tone="neutral" size={size} className={className} leading={<SourceIcon source={source} size={size === 'sm' ? 11 : 12} className="shrink-0" />}>
      {sourceLabel(source)}
    </Badge>
  );
}

export default Badge;
