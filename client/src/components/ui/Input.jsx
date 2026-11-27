import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn.js';

export const inputBase =
  'w-full rounded-lg border border-border bg-surface-2 text-sm text-fg placeholder:text-fg-subtle outline-none transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-strong focus:border-accent/60 focus:ring-3 focus:ring-accent/15 disabled:opacity-60';

export const Input = forwardRef(function Input({ className, icon: Icon, suffix, size = 'md', ...rest }, ref) {
  const h = size === 'sm' ? 'h-8 text-[13px]' : size === 'lg' ? 'h-11 text-[15px]' : 'h-9';
  if (!Icon && !suffix) return <input ref={ref} className={cn(inputBase, h, 'px-3', className)} {...rest} />;
  return (
    <div className={cn('relative flex items-center', className)}>
      {Icon && <Icon size={15} className="pointer-events-none absolute left-3 text-fg-subtle" />}
      <input ref={ref} className={cn(inputBase, h, Icon ? 'pl-9' : 'pl-3', suffix ? 'pr-10' : 'pr-3')} {...rest} />
      {suffix && <div className="absolute right-2 flex items-center text-fg-subtle">{suffix}</div>}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(inputBase, 'min-h-20 px-3 py-2 leading-relaxed', className)} {...rest} />;
});

/** Secret field: shows the masked server value; a new value replaces it. */
export function SecretInput({ value, onChange, placeholder = 'Not set', ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <Input
      type={show ? 'text' : 'password'}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => {
        // Masked value: select it so typing replaces it.
        if (String(e.target.value).startsWith('••••')) e.target.select();
      }}
      placeholder={placeholder}
      autoComplete="new-password"
      spellCheck={false}
      suffix={
        <button type="button" className="rounded p-1 hover:text-fg" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide' : 'Show'}>
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      }
      {...rest}
    />
  );
}

export function Label({ className, children, ...rest }) {
  return (
    <label className={cn('text-[13px] font-medium text-fg', className)} {...rest}>
      {children}
    </label>
  );
}

/** Label + control + hint/error. */
export function Field({ label, hint, error, className, children, htmlFor, right }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {(label || right) && (
        <div className="flex items-center justify-between gap-2">
          {label && <Label htmlFor={htmlFor}>{label}</Label>}
          {right}
        </div>
      )}
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs leading-relaxed text-fg-subtle">{hint}</p> : null}
    </div>
  );
}

export default Input;
