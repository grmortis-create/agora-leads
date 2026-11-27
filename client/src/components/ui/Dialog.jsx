import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { Button } from './Button.jsx';

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

/** Stack of open overlays so Escape only closes the top one. */
const stack = [];
export function useOverlayEscape(open, onClose) {
  const id = useRef(Symbol('overlay'));
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    if (!open) return;
    const me = id.current;
    stack.push(me);
    const onKey = (e) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === me) {
        e.stopPropagation();
        cb.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = stack.indexOf(me);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [open]);
}

export function Dialog({ open, onClose, title, description, icon: Icon, children, footer, size = 'md', className, bodyClassName }) {
  useOverlayEscape(open, onClose);
  const panel = useRef(null);
  useEffect(() => {
    if (open) setTimeout(() => panel.current?.querySelector('[data-autofocus], input, textarea, select')?.focus(), 30);
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto p-4 pt-[10vh]" role="dialog" aria-modal="true">
      <div className="animate-fade-in fixed inset-0 bg-[var(--backdrop)] backdrop-blur-[2px]" onMouseDown={onClose} />
      <div ref={panel} className={cn('animate-pop-in relative w-full rounded-2xl border border-border bg-elevated shadow-[var(--shadow-pop)]', SIZES[size], className)}>
        {(title || description) && (
          <div className="flex items-start gap-3 px-6 pb-2 pt-5">
            {Icon && (
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-fg-muted">
                <Icon size={17} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {title && <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>}
              {description && <p className="mt-1 text-sm leading-relaxed text-fg-muted">{description}</p>}
            </div>
            <button onClick={onClose} className="-mr-2 -mt-1 rounded-lg p-1.5 text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label="Close">
              <X size={17} />
            </button>
          </div>
        )}
        <div className={cn('px-6 py-4', bodyClassName)}>{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-border bg-surface/60 px-6 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- confirm() ---------------- */
const ConfirmCtx = createContext(null);

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);
  const confirm = useCallback((opts) => {
    return new Promise((resolve) => {
      resolver.current = resolve;
      setState(typeof opts === 'string' ? { title: opts } : opts);
    });
  }, []);
  const close = (v) => {
    resolver.current?.(v);
    resolver.current = null;
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Dialog
        open={!!state}
        onClose={() => close(false)}
        title={state?.title}
        icon={state?.danger ? AlertTriangle : state?.icon}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => close(false)}>
              {state?.cancelText || 'Cancel'}
            </Button>
            <Button variant={state?.danger ? 'danger' : 'primary'} onClick={() => close(true)} data-autofocus>
              {state?.confirmText || 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="text-sm leading-relaxed text-fg-muted">{state?.body}</div>
      </Dialog>
    </ConfirmCtx.Provider>
  );
}

/** const confirm = useConfirm(); if (await confirm({ title, body, danger, confirmText })) ... */
export const useConfirm = () => useContext(ConfirmCtx);

export default Dialog;
