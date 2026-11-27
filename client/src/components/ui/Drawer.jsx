import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn.js';
import { useOverlayEscape } from './Dialog.jsx';

/** Right slide-over. */
export function Drawer({ open, onClose, width = 600, className, children, label = 'Panel' }) {
  useOverlayEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={label}>
      <div className="animate-fade-in absolute inset-0 bg-[var(--backdrop)]" onMouseDown={onClose} />
      <aside
        style={{ width: `min(${width}px, 100vw)` }}
        className={cn(
          'animate-slide-in-right absolute inset-y-0 right-0 flex flex-col border-l border-border bg-bg shadow-[var(--shadow-pop)]',
          className,
        )}
      >
        {children}
      </aside>
    </div>,
    document.body,
  );
}

export default Drawer;
