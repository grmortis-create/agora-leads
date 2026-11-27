import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Search, Star, Users, ExternalLink, Download, CheckCheck, Link2, ShieldOff, Check, SearchX, X, Trash2 } from 'lucide-react';
import { WEBSITE_STATUSES } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { cn } from '@/lib/cn.js';
import { categoryLabel, fmtCompact, fmtNum, pluralize } from '@/lib/format.js';
import { useLeadDrawer } from '@/lib/drawer.js';
import { useEvents } from '@/lib/events.jsx';
import { Card, Input, Select, Button, Checkbox, Badge, WebsiteBadge, EmptyState } from '@/components/ui/index.js';
import { ContactIcons } from '@/components/leads/ContactIcons.jsx';

const NO_SITE = ['none', 'social_only'];
const keyOf = (c, i) => c.key || `${c.source}:${c.source_ref || c.name}:${i}`;

export function ResultsTable({ jobId, candidates, setCandidates, stats, onClear }) {
  const navigate = useNavigate();
  const { openLead } = useLeadDrawer();
  const { publish } = useEvents();
  const [q, setQ] = useState('');
  const [ws, setWs] = useState('');
  const [hideDup, setHideDup] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [audit, setAudit] = useState(true);
  const [enrich, setEnrich] = useState(true);
  const [importing, setImporting] = useState(false);

  const rows = useMemo(() => candidates.map((c, i) => ({ ...c, _k: keyOf(c, i) })), [candidates]);
  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((c) => {
      if (hideDup && (c.duplicate_of || c.suppressed || c._imported)) return false;
      if (ws && (c.website_status || 'unknown') !== ws) return false;
      if (term && ![c.name, c.city, c.address, c.category, c.snippet, c.instagram].filter(Boolean).join(' ').toLowerCase().includes(term)) return false;
      return true;
    });
  }, [rows, q, ws, hideDup]);

  const isNew = (c) => !c.duplicate_of && !c.suppressed && !c._imported;
  const selectable = visible.filter(isNew);
  const allOnPage = selectable.length > 0 && selectable.every((c) => selected.has(c._k));
  const someOnPage = selectable.some((c) => selected.has(c._k));

  const toggle = (k) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allOnPage) selectable.forEach((c) => n.delete(c._k));
      else selectable.forEach((c) => n.add(c._k));
      return n;
    });
  const selectNewNoSite = () => {
    const pick = rows.filter((c) => isNew(c) && NO_SITE.includes(c.website_status));
    setSelected(new Set(pick.map((c) => c._k)));
    if (!pick.length) toast.info('No new results without a website');
  };

  const doImport = async () => {
    const chosen = rows.filter((c) => selected.has(c._k));
    if (!chosen.length) return;
    setImporting(true);
    try {
      const leads = chosen.map(({ _k, _imported, ...c }) => c);
      const r = await api.post('/leads/import', { leads, audit, enrich });
      const chosenKeys = new Set(chosen.map((c) => c._k));
      setCandidates((list) => list.map((c, i) => (chosenKeys.has(keyOf(c, i)) ? { ...c, _imported: true } : c)));
      setSelected(new Set());
      publish('leads', { action: 'imported', count: r?.created ?? chosen.length, local: true });
      const extra = [r?.duplicates ? `${r.duplicates} already existed` : null, r?.suppressed ? `${r.suppressed} suppressed` : null, r?.job_id ? (audit && enrich ? 'auditing + finding contacts…' : audit ? 'auditing websites…' : 'finding contacts…') : null]
        .filter(Boolean)
        .join(' · ');
      toast.success(`Imported ${pluralize(r?.created ?? 0, 'lead')}`, {
        description: extra || undefined,
        duration: 9000,
        action: { label: 'View leads', onClick: () => navigate('/leads?sort=-created_at') },
      });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setImporting(false);
    }
  };

  // Remove wrong results from the list. The change is saved in the search job, so they do not come back.
  const removeRows = async (keys) => {
    const set = new Set(keys);
    const serverKeys = rows.filter((c) => set.has(c._k) && c.key).map((c) => c.key);
    setCandidates((list) => list.filter((c, i) => !set.has(keyOf(c, i))));
    setSelected((s) => new Set([...s].filter((k) => !set.has(k))));
    if (jobId && serverKeys.length) {
      try {
        await api.post(`/jobs/${jobId}/remove-results`, { keys: serverKeys });
      } catch (e) {
        toast.error(`Could not save the change: ${e.message}`);
      }
    }
    if (keys.length > 1) toast.success(`Removed ${pluralize(keys.length, 'result')}`);
  };

  const noSiteCount = rows.filter((c) => NO_SITE.includes(c.website_status)).length;
  const dupCount = rows.filter((c) => c.duplicate_of).length;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-5 py-4">
        <div>
          <h3 className="text-[14px] font-semibold tracking-[-0.01em]">Results</h3>
          <p className="mt-0.5 text-xs text-fg-subtle">
            <span className="num">{fmtNum(stats?.found ?? rows.length)}</span> found · <span className="num">{fmtNum(stats?.no_website ?? noSiteCount)}</span> without website ·{' '}
            <span className="num">{fmtNum(stats?.duplicates ?? dupCount)}</span> already leads
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Input size="sm" icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter results" className="w-48" />
          <Select
            size="sm"
            value={ws}
            onChange={(e) => setWs(e.target.value)}
            placeholder="Any website status"
            options={WEBSITE_STATUSES.map((w) => ({ value: w.key, label: w.label }))}
            className="w-44"
          />
          <Checkbox checked={hideDup} onChange={setHideDup} label="Hide existing" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2/40 px-5 py-2.5">
        <Button size="sm" variant="secondary" icon={CheckCheck} onClick={selectNewNoSite}>
          Select all new without website
        </Button>
        {selected.size > 0 && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
            <Button size="sm" variant="ghost" icon={Trash2} className="text-danger" onClick={() => removeRows([...selected])}>
              Remove {selected.size} selected
            </Button>
          </>
        )}
        {onClear && (
          <Button size="sm" variant="ghost" icon={X} onClick={onClear} title="Remove all these results from the page">
            Clear all results
          </Button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-4">
          <Checkbox checked={audit} onChange={setAudit} label="Audit websites" />
          <Checkbox checked={enrich} onChange={setEnrich} label="Find contacts" />
          <Button size="sm" variant="primary" icon={Download} disabled={!selected.size} loading={importing} onClick={doImport}>
            Import {selected.size ? <span className="num">{selected.size}</span> : null} selected
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState compact icon={SearchX} title={rows.length ? 'No results match these filters' : 'No businesses found'} description={rows.length ? 'Clear the filters above to see everything.' : 'Try a bigger radius, more categories, or another source.'} />
      ) : (
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-[13px]">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr className="text-left text-[11.5px] font-medium uppercase tracking-wide text-fg-subtle">
                <th className="w-10 border-b border-border py-2.5 pl-5 pr-2">
                  <Checkbox checked={allOnPage} indeterminate={!allOnPage && someOnPage} onChange={toggleAll} />
                </th>
                <th className="border-b border-border px-3 py-2.5 font-medium">Business</th>
                <th className="border-b border-border px-3 py-2.5 font-medium">Category</th>
                <th className="border-b border-border px-3 py-2.5 font-medium">City</th>
                <th className="border-b border-border px-3 py-2.5 font-medium">Contacts</th>
                <th className="border-b border-border px-3 py-2.5 font-medium">Website</th>
                <th className="border-b border-border px-3 py-2.5 text-right font-medium">Signals</th>
                <th className="border-b border-border py-2.5 pl-3 pr-2 font-medium">State</th>
                <th className="w-10 border-b border-border py-2.5 pr-4" aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const on = selected.has(c._k);
                const fresh = isNew(c);
                return (
                  <tr
                    key={c._k}
                    onClick={() => fresh && toggle(c._k)}
                    className={cn('group transition-colors', fresh ? 'cursor-pointer hover:bg-surface-2/60' : 'opacity-70', on && 'bg-accent-soft/60 hover:bg-accent-soft')}
                  >
                    <td className="border-b border-border py-2.5 pl-5 pr-2 align-middle">
                      <Checkbox checked={on} disabled={!fresh} onChange={() => toggle(c._k)} />
                    </td>
                    <td className="max-w-[340px] border-b border-border px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium text-fg" title={c.name}>
                          {c.name}
                        </span>
                        {c.url && (
                          <a href={c.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="shrink-0 text-fg-subtle opacity-0 hover:text-fg group-hover:opacity-100" title="Open source page">
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                      {c.extra?.need?.reason_el && (
                        <div className="mt-0.5 truncate text-xs text-fg-muted" lang="el" title={c.extra.need.reason_el}>
                          Need {c.extra.need.score}/5: {c.extra.need.reason_el}
                        </div>
                      )}
                      {(c.snippet || c.address) && (
                        <div className="mt-0.5 truncate text-xs text-fg-subtle" title={c.snippet || c.address}>
                          {c.snippet || c.address}
                        </div>
                      )}
                    </td>
                    <td className="max-w-[170px] border-b border-border px-3 py-2.5 text-fg-muted">
                      <span className="block truncate" title={categoryLabel(c.category)}>
                        {categoryLabel(c.category)}
                      </span>
                    </td>
                    <td className="max-w-[150px] border-b border-border px-3 py-2.5 text-fg-muted">
                      <span className="block truncate" title={[c.city, c.address].filter(Boolean).join(' · ')}>
                        {c.city || '—'}
                      </span>
                    </td>
                    <td className="border-b border-border px-3 py-2.5">
                      <ContactIcons item={c} />
                    </td>
                    <td className="border-b border-border px-3 py-2.5">
                      <WebsiteBadge status={c.website_status || 'unknown'} size="sm" />
                    </td>
                    <td className="num border-b border-border px-3 py-2.5 text-right text-xs text-fg-muted">
                      <div className="flex items-center justify-end gap-3">
                        {c.rating != null && (
                          <span className="inline-flex items-center gap-1" title={`${c.rating} rating · ${fmtNum(c.reviews)} reviews`}>
                            <Star size={12} className="fill-amber-400 text-amber-400" />
                            {Number(c.rating).toFixed(1)}
                            {c.reviews != null && <span className="text-fg-subtle">({fmtCompact(c.reviews)})</span>}
                          </span>
                        )}
                        {c.followers != null && (
                          <span className="inline-flex items-center gap-1" title={`${fmtNum(c.followers)} followers`}>
                            <Users size={12} className="text-fg-subtle" />
                            {fmtCompact(c.followers)}
                          </span>
                        )}
                        {c.rating == null && c.followers == null && <span className="text-fg-subtle">—</span>}
                      </div>
                    </td>
                    <td className="border-b border-border py-2.5 pl-3 pr-2">
                      {c._imported ? (
                        <Badge tone="success" size="sm" icon={Check}>
                          Imported
                        </Badge>
                      ) : c.duplicate_of ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openLead(c.duplicate_of);
                          }}
                          className="inline-flex"
                          title="Open the existing lead"
                        >
                          <Badge tone="accent" size="sm" icon={Link2} className="hover:brightness-110">
                            Already a lead
                          </Badge>
                        </button>
                      ) : c.suppressed ? (
                        <Badge tone="danger" size="sm" icon={ShieldOff} title="On the do-not-contact list">
                          Suppressed
                        </Badge>
                      ) : (
                        <Badge tone="neutral" size="sm">
                          New
                        </Badge>
                      )}
                    </td>
                    <td className="border-b border-border py-2.5 pr-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRows([c._k]);
                        }}
                        className="grid h-7 w-7 place-items-center rounded-md text-fg-subtle opacity-60 hover:bg-red-500/10 hover:text-red-500 hover:opacity-100 group-hover:opacity-100"
                        title="Remove this result (wrong business, has a website …)"
                        aria-label={`Remove ${c.name}`}
                      >
                        <X size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default ResultsTable;
