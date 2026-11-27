import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn.js';

const VARIANTS = {
  primary:
    'bg-accent-gradient text-white border border-white/10 shadow-[0_1px_0_0_rgb(255_255_255/0.18)_inset,0_6px_16px_-6px_rgb(139_92_246/0.55)] hover:brightness-110 active:brightness-95',
  secondary: 'bg-surface-2 text-fg border border-border hover:bg-surface-3 hover:border-border-strong',
  outline: 'bg-transparent text-fg border border-border-strong hover:bg-surface-2',
  ghost: 'bg-transparent text-fg-muted border border-transparent hover:text-fg hover:bg-surface-2',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 hover:bg-red-500/15',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/18',
  link: 'bg-transparent text-accent border border-transparent !px-0 hover:underline underline-offset-4',
};
const SIZES = {
  xs: 'h-7 px-2 text-xs gap-1 rounded-md',
  sm: 'h-8 px-2.5 text-[13px] gap-1.5 rounded-lg',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-[15px] gap-2 rounded-xl',
  icon: 'h-8 w-8 rounded-lg justify-center',
  'icon-sm': 'h-7 w-7 rounded-md justify-center',
};
const ICON = { xs: 13, sm: 14, md: 16, lg: 17, icon: 16, 'icon-sm': 14 };

export const Button = forwardRef(function Button(
  { as: As = 'button', variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading, className, children, disabled, type, ...rest },
  ref,
) {
  const isBtn = As === 'button';
  return (
    <As
      ref={ref}
      type={isBtn ? type || 'button' : undefined}
      disabled={isBtn ? disabled || loading : undefined}
      aria-disabled={!isBtn && (disabled || loading) ? true : undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center whitespace-nowrap font-medium transition-[background-color,border-color,color,filter,opacity] duration-150 disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={ICON[size]} className="animate-spin" /> : Icon ? <Icon size={ICON[size]} strokeWidth={2} /> : null}
      {children}
      {IconRight && !loading ? <IconRight size={ICON[size]} strokeWidth={2} className="opacity-70" /> : null}
    </As>
  );
});

export default Button;
