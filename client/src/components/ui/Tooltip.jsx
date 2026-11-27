import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn.js';

/** Hover/focus tooltip rendered in a portal (never clipped by overflow). */
export function Tooltip({ content, children, side = 'top', className, delay = 250 }) {
  const ref = useRef(null);
  const tip = useRef(null);
  const timer = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: -9999, left: -9999 });

  useLayoutEffect(() => {
    if (!open || !ref.current || !tip.current) return;
    const r = ref.current.getBoundingClientRect();
    const t = tip.current.getBoundingClientRect();
    let top = side === 'bottom' ? r.bottom + 6 : side === 'right' ? r.top + r.height / 2 - t.height / 2 : r.top - t.height - 6;
    let left = side === 'right' ? r.right + 8 : r.left + r.width / 2 - t.width / 2;
    left = Math.max(6, Math.min(left, window.innerWidth - t.width - 6));
    if (top < 6) top = r.bottom + 6;
    setPos({ top, left });
  }, [open, side, content]);

  if (!content) return children;
  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };
  return (
    <span ref={ref} className={cn('inline-flex', className)} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {open &&
        createPortal(
          <div
            ref={tip}
            role="tooltip"
            style={{ top: pos.top, left: pos.left }}
            className="animate-fade-in pointer-events-none fixed z-[100] max-w-xs rounded-md border border-border bg-elevated px-2 py-1 text-xs font-medium text-fg shadow-[var(--shadow-pop)]"
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  );
}

export default Tooltip;
