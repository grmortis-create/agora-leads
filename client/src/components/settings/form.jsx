// Small form building blocks for the Settings sections.
import { Info, ExternalLink, KeyRound } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { Card, Input, SecretInput, Field, Switch, Badge, Textarea } from '@/components/ui/index.js';

export function SectionCard({ title, description, icon: Icon, actions, children, className }) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {Icon && (
              <span className="mt-px grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-fg-muted">
                <Icon size={15} />
              </span>
            )}
            <div className="min-w-0">
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-fg">{title}</h3>
              {description && <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg-subtle">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="px-5 py-5">{children}</div>
    </Card>
  );
}

export const Grid = ({ children, className, cols = 2 }) => (
  <div className={cn('grid gap-x-5 gap-y-4', cols === 3 ? 'md:grid-cols-3' : cols === 1 ? '' : 'md:grid-cols-2', className)}>{children}</div>
);

export function TextField({ label, hint, value, onChange, className, placeholder, type = 'text', ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Input type={type} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

export function AreaField({ label, hint, value, onChange, className, rows = 3, placeholder }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Textarea rows={rows} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function NumberField({ label, hint, value, onChange, className, min, max, step = 1, suffix }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        suffix={suffix ? <span className="pr-1 text-xs">{suffix}</span> : undefined}
        className="num"
      />
    </Field>
  );
}

export function SecretField({ label, hint, value, onChange, isSet, className, placeholder }) {
  return (
    <Field
      label={label}
      hint={hint}
      className={className}
      right={
        <Badge size="sm" tone={isSet ? 'success' : 'neutral'} icon={KeyRound}>
          {isSet ? 'Set' : 'Not set'}
        </Badge>
      }
    >
      <SecretInput value={value} onChange={onChange} placeholder={placeholder || (isSet ? 'Saved — type to replace' : 'Paste here')} />
    </Field>
  );
}

export function SwitchRow({ label, description, checked, onChange, className, disabled }) {
  return (
    <div className={cn('rounded-lg border border-border bg-surface-2/40 px-4 py-3', className)}>
      <Switch label={label} description={description} checked={!!checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

/** Callout with setup help. */
export function Help({ title, children, className, tone = 'info' }) {
  return (
    <div
      className={cn(
        'flex gap-3 rounded-xl border px-4 py-3 text-[12.5px] leading-relaxed',
        tone === 'warn' ? 'border-amber-500/25 bg-amber-500/8 text-amber-800 dark:text-amber-200' : 'border-border bg-surface-2/50 text-fg-muted',
        className,
      )}
    >
      <Info size={15} className={cn('mt-0.5 shrink-0', tone === 'warn' ? 'text-amber-500' : 'text-accent')} />
      <div className="min-w-0 space-y-1">
        {title && <div className="font-medium text-fg">{title}</div>}
        {children}
      </div>
    </div>
  );
}

export function ExtLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent underline-offset-2 hover:underline">
      {children || href}
      <ExternalLink size={11} />
    </a>
  );
}

/** Immutable set of a nested key. */
export const setIn = (obj, path, v) => {
  const ks = Array.isArray(path) ? path : String(path).split('.');
  const out = Array.isArray(obj) ? obj.slice() : { ...(obj || {}) };
  let cur = out;
  for (let i = 0; i < ks.length - 1; i++) {
    const k = ks[i];
    cur[k] = Array.isArray(cur[k]) ? cur[k].slice() : { ...(cur[k] || {}) };
    cur = cur[k];
  }
  cur[ks[ks.length - 1]] = v;
  return out;
};
