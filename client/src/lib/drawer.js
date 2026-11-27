// The lead drawer is driven by `?lead=<id>` so it is linkable from anywhere.
import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useLeadDrawer() {
  const [sp, setSp] = useSearchParams();
  const leadId = sp.get('lead') ? Number(sp.get('lead')) : null;
  const tab = sp.get('tab') || null;

  const openLead = useCallback(
    (id, opts = {}) => {
      if (!id) return;
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev);
          n.set('lead', String(id));
          if (opts.tab) n.set('tab', opts.tab);
          else n.delete('tab');
          return n;
        },
        { replace: !!opts.replace },
      );
    },
    [setSp],
  );
  const closeLead = useCallback(() => {
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      n.delete('lead');
      n.delete('tab');
      return n;
    });
  }, [setSp]);
  return { leadId, tab, openLead, closeLead };
}

/** href that keeps the current page and opens a lead. */
export const leadHref = (id, path = '') => `${path}?lead=${id}`;
