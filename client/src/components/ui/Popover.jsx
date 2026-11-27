import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { useOverlayEscape } from './Dialog.jsx';

/**
 * Popover anchored to a trigger, rendered in a portal.
 * <Popover trigger={({ open, toggle }) => <Button onClick={toggle}/>}>{({ close }) => ...}</Popover>
 */
export function Popover({ trigger, children, align = 'start', width, className, side = 'bottom' }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const panel = useRef(null);
  const [pos, setPos] = useState({ top: -9999, left: -9999 });
  const close = () => setOpen(false);
  useOverlayEscape(open, close);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      const p = panel.current?.getBoundingClientRect();
      if (!r || !p) return;
      let left = align === 'end' ? r.right - p.width : align === 'center' ? r.left + r.width / 2 - p.width / 2 : r.left;
      left = Math.max(8, Math.min(left, window.innerWidth - p.width - 8));
      let top = side === 'top' ? r.top - p.height - 6 : r.bottom + 6;
      if (top + p.height > window.innerHeight - 8) top = Math.max(8, r.top - p.height - 6);
      setPos({ top, left });
    };
    place();
    const onDoc = (e) => {
      if (panel.current?.contains(e.target) || anchor.current?.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('mousedown', onDoc);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('mousedown', onDoc);
    };
  }, [open, align, side]);

  return (
    <>
      <span ref={anchor} className="inline-flex">
        {trigger({ open, toggle: () => setOpen((o) => !o), close })}
      </span>
      {open &&
        createPortal(
          <div
            ref={panel}
            style={{ top: pos.top, left: pos.left, width }}
            className={cn('animate-pop-in fixed z-[90] min-w-44 rounded-xl border border-border bg-elevated p-1 shadow-[var(--shadow-pop)]', className)}
          >
            {typeof children === 'function' ? children({ close }) : children}
          </div>,
          document.body,
        )}
    </>
  );
}

export function MenuItem({ icon: Icon, children, onClick, danger, checked, color, hint, disabled }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:opacity-40',
        danger ? 'text-red-500 hover:bg-red-500/10' : 'text-fg hover:bg-surface-3',
      )}
    >
      {color ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} /> : Icon ? <Icon size={14} className="shrink-0 text-fg-muted" /> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="text-[11px] text-fg-subtle">{hint}</span>}
      {checked && <Check size={14} className="shrink-0 text-accent" strokeWidth={2.5} />}
    </button>
  );
}

export const MenuSeparator = () => <div className="my-1 h-px bg-border" />;
export const MenuLabel = ({ children }) => <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{children}</div>;

export default Popover;
