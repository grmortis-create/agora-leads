// Small building blocks shared by the lead drawer sections.
import { useEffect, useRef, useState } from 'react';
import { Pencil, Check, X } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { inputBase } from '@/components/ui/Input.jsx';

/** Card-like section inside the drawer. */
export function Section({ title, icon: Icon, actions, children, className, bodyClassName, subtitle }) {
  return (
    <section className={cn('rounded-xl border border-border bg-surface shadow-[var(--shadow-card)]', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-3.5">
          <div className="flex min-w-0 items-center gap-2">
            {Icon && <Icon size={15} className="shrink-0 text-fg-subtle" />}
            <h3 className="truncate text-[13px] font-semibold tracking-[-0.005em] text-fg">{title}</h3>
            {subtitle && <span className="truncate text-xs text-fg-subtle">{subtitle}</span>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </header>
      )}
      <div className={cn('px-4 pb-4', !title && !actions && 'pt-4', bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * Click-to-edit text. Enter / blur saves, Escape cancels.
 * onSave(value) may return a promise; while pending the field shows saving state.
 */
export function InlineText({
  value,
  onSave,
  placeholder = 'Add…',
  className,
  inputClassName,
  type = 'text',
  multiline = false,
  display,
  disabled,
  mono,
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const [saving, setSaving] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!editing) setDraft(value ?? '');
  }, [value, editing]);
  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.select?.();
    }
  }, [editing]);

  const commit = async () => {
    const next = typeof draft === 'string' ? draft.trim() : draft;
    if ((next ?? '') === (value ?? '')) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(next === '' ? null : next);
      setEditing(false);
    } catch {
      /* caller toasts; stay in edit mode */
    } finally {
      setSaving(false);
    }
  };
  const cancel = () => {
    setDraft(value ?? '');
    setEditing(false);
  };

  if (editing) {
    const common = {
      ref,
      value: draft ?? '',
      disabled: saving,
      onChange: (e) => setDraft(e.target.value),
      onKeyDown: (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          e.preventDefault();
          cancel();
        }
        if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          commit();
        }
      },
      onBlur: commit,
      placeholder,
    };
    return (
      <div className={cn('flex min-w-0 flex-1 items-center gap-1', className)}>
        {multiline ? (
          <textarea {...common} rows={3} className={cn(inputBase, 'px-2 py-1.5 text-[13px]', inputClassName)} />
        ) : (
          <input {...common} type={type} className={cn(inputBase, 'h-7 px-2 text-[13px]', mono && 'font-mono', inputClassName)} />
        )}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={commit}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-emerald-600 hover:bg-surface-2 dark:text-emerald-400"
          aria-label="Save"
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={cancel}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg-subtle hover:bg-surface-2 hover:text-fg"
          aria-label="Cancel"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  const empty = value == null || value === '';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setEditing(true)}
      className={cn(
        'group/inline flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[13px] transition-colors hover:bg-surface-2 disabled:pointer-events-none',
        empty ? 'text-fg-subtle' : 'text-fg',
        mono && 'font-mono',
        className,
      )}
      title="Click to edit"
    >
      <span className="min-w-0 truncate">{empty ? placeholder : display ?? value}</span>
      <Pencil size={11} className="shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover/inline:opacity-100" />
    </button>
  );
}

/** Tiny square icon button / link used in contact rows. */
export function IconAction({ icon: Icon, href, onClick, label, target = '_blank', className, children }) {
  const cls = cn(
    'inline-flex h-7 min-w-7 shrink-0 items-center justify-center gap-1 rounded-md border border-transparent px-1.5 text-fg-subtle transition-colors hover:border-border hover:bg-surface-2 hover:text-fg',
    className,
  );
  if (href) {
    return (
      <a
        href={href}
        target={href.startsWith('http') ? target : undefined}
        rel="noreferrer"
        className={cls}
        title={label}
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        {Icon && <Icon size={14} />}
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls} title={label} aria-label={label}>
      {Icon && <Icon size={14} />}
      {children}
    </button>
  );
}
