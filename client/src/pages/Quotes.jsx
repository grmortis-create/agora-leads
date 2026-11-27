import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Calculator, Check, Copy, Save, Settings2, Package, Puzzle, Wrench, Percent, UserRound, Clock, Minus, Plus, History, ExternalLink } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useApi } from '@/lib/hooks.js';
import { fmtEur, fmtDateShort } from '@/lib/format.js';
import { copyText } from '@/lib/links.js';
import { useLeadActions, statusIndex } from '@/lib/leads.js';
import { useLeadDrawer } from '@/lib/drawer.js';
import { cn } from '@/lib/cn.js';
import { Button, Input, Textarea, Field, Card, CardHeader, CardBody, Checkbox, Badge, StatusPill, Skeleton, PageHeader } from '@/components/ui/index.js';
import { LeadPicker } from '@/components/templates/LeadPicker.jsx';
import { normalizePricing, computeQuote, quoteText } from '@/components/quotes/quote.js';

function Row({ label, value, strong, muted, negative }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1', strong ? 'text-[15px] font-semibold text-fg' : 'text-[13px]', muted ? 'text-fg-subtle' : !strong && 'text-fg-muted')}>
      <span>{label}</span>
      <span className={cn('num', negative && 'text-emerald-600 dark:text-emerald-400', !muted && !negative && 'text-fg')}>{value}</span>
    </div>
  );
}

function SelectCard({ selected, onClick, title, price, suffix, sub, items = [], badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'relative flex h-full flex-col rounded-xl border p-4 text-left transition-[border-color,box-shadow,background-color] duration-150',
        selected
          ? 'border-accent/60 bg-accent-soft shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)]'
          : 'border-border bg-surface-2/40 hover:border-border-strong hover:bg-surface-2',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13.5px] font-semibold leading-snug text-fg">{title}</div>
        <span
          className={cn(
            'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
            selected ? 'border-transparent bg-accent text-white' : 'border-border-strong',
          )}
        >
          {selected && <Check size={12} strokeWidth={3} />}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-[20px] font-semibold tracking-[-0.02em] text-fg">{fmtEur(price)}</span>
        {suffix && <span className="text-xs text-fg-subtle">{suffix}</span>}
      </div>
      {sub && <div className="mt-0.5 text-xs text-fg-subtle">{sub}</div>}
      {badge}
      {items.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
          {items.map((it, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] leading-snug text-fg-muted">
              <Check size={13} className="mt-0.5 shrink-0 text-emerald-500" />
              <span>{it}</span>
            </li>
          ))}
        </ul>
      )}
    </button>
  );
}

function Qty({ value, onChange }) {
  return (
    <div className="flex items-center rounded-md border border-border bg-surface">
      <button type="button" className="grid h-6 w-6 place-items-center text-fg-subtle hover:text-fg" onClick={() => onChange(Math.max(1, value - 1))} aria-label="Less">
        <Minus size={12} />
      </button>
      <span className="num w-5 text-center text-xs font-medium">{value}</span>
      <button type="button" className="grid h-6 w-6 place-items-center text-fg-subtle hover:text-fg" onClick={() => onChange(Math.min(99, value + 1))} aria-label="More">
        <Plus size={12} />
      </button>
    </div>
  );
}

export default function Quotes() {
  const [sp, setSp] = useSearchParams();
  const { openLead } = useLeadDrawer();
  const { patch, addActivity } = useLeadActions();
  const settingsReq = useApi('/settings');
  const pricing = useMemo(() => normalizePricing(settingsReq.data?.pricing), [settingsReq.data]);
  const profile = settingsReq.data?.profile || {};
  const usingDefaults = !settingsReq.data?.pricing;

  const [lead, setLead] = useState(null);
  const [pkgKey, setPkgKey] = useState(null);
  const [addons, setAddons] = useState({});
  const [maint, setMaint] = useState('basic');
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // default package once pricing is known
  useEffect(() => {
    if (!pkgKey && pricing.packages.length) setPkgKey(pricing.packages[Math.min(1, pricing.packages.length - 1)].key);
    if (maint && !pricing.maintenance.find((m) => m.key === maint)) setMaint(pricing.maintenance[0]?.key || null);
  }, [pricing, pkgKey, maint]);

  // own URL param for the quote lead (?lead= belongs to the drawer)
  const quoteLeadId = sp.get('quote_lead');
  useEffect(() => {
    if (!quoteLeadId) return;
    if (lead?.id === Number(quoteLeadId)) return;
    api
      .get(`/leads/${quoteLeadId}`)
      .then((r) => setLead(r?.lead || null))
      .catch((e) => toast.error(e.message));
  }, [quoteLeadId]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseLead = (l) => {
    setLead(l);
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (l) n.set('quote_lead', String(l.id));
        else n.delete('quote_lead');
        return n;
      },
      { replace: true },
    );
  };

  const saved = lead?.extra?.quote;
  const loadSaved = () => {
    if (!saved) return;
    if (saved.package) setPkgKey(saved.package);
    const a = {};
    for (const x of saved.addons || []) {
      if (typeof x === 'string') a[x] = 1;
      else if (x?.key) a[x.key] = x.qty || 1;
    }
    setAddons(a);
    if (saved.maintenance) setMaint(saved.maintenance);
    setDiscount(Number(saved.discount) || 0);
    if (saved.notes) setNotes(saved.notes);
    toast.success('Loaded the saved quote');
  };

  const q = computeQuote(pricing, { pkg: pkgKey, addons, maint, discount });
  const text = quoteText({ lead, pricing, q, notes, profile });

  const toggleAddon = (key, on) =>
    setAddons((a) => {
      const n = { ...a };
      if (on) n[key] = 1;
      else delete n[key];
      return n;
    });

  const saveToLead = async () => {
    if (!lead) return toast.error('Pick a lead first');
    setSaving(true);
    try {
      const quote = {
        package: pkgKey,
        addons: q.addons.map((a) => ({ key: a.key, qty: a.qty })),
        maintenance: maint,
        discount: q.discountPct,
        total: q.net,
        total_with_vat: q.total,
        monthly: q.monthly,
        notes: notes || undefined,
        at: new Date().toISOString(),
      };
      const body = { deal_value: q.net, monthly_value: q.monthly, extra: { ...(lead.extra || {}), quote } };
      if (lead.status !== 'lost' && statusIndex(lead.status) < statusIndex('negotiating')) body.status = 'negotiating';
      const updated = await patch(lead.id, body);
      try {
        await addActivity(lead.id, {
          type: 'quote',
          direction: 'out',
          subject: `Quote ${fmtEur(q.net)}${q.monthly ? ` + ${fmtEur(q.monthly)}/mo` : ''}`,
          body: text,
        });
      } catch (e) {
        toast.warning(`Quote saved, but the timeline entry failed: ${e.message}`);
      }
      if (updated) setLead(updated);
      toast.success(`Quote saved to ${lead.name}`, {
        description: body.status ? 'Status moved to In talks.' : undefined,
        action: { label: 'Open', onClick: () => openLead(lead.id) },
      });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const loading = settingsReq.loading && !settingsReq.loaded;

  return (
    <div>
      <PageHeader
        icon={Calculator}
        title="Quotes"
        description="Build a price in seconds, copy a clean Greek quote, and save it to the lead."
        actions={
          <Button as={Link} to="/settings?section=pricing" variant="ghost" icon={Settings2}>
            Edit prices
          </Button>
        }
      />

      {settingsReq.error && (
        <div className="mb-5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-700 dark:text-amber-300">
          Could not load your settings ({settingsReq.error.message}). Showing the default prices.
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader title="Client" subtitle="Optional: pick a lead to personalise and save the quote" icon={UserRound} />
            <CardBody className="space-y-3">
              <LeadPicker value={lead} onChange={chooseLead} placeholder="Search a lead (optional)…" />
              {lead && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
                  <StatusPill status={lead.status} size="sm" />
                  {lead.deal_value ? <span>Current deal: <span className="num text-fg-muted">{fmtEur(lead.deal_value)}</span></span> : null}
                  {saved && (
                    <Button size="xs" variant="secondary" icon={History} onClick={loadSaved}>
                      Load saved quote ({fmtDateShort(saved.at)})
                    </Button>
                  )}
                  <Button size="xs" variant="ghost" icon={ExternalLink} onClick={() => openLead(lead.id)}>
                    Open lead
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Package" subtitle="Prices without VAT" icon={Package} />
            <CardBody>
              {loading ? (
                <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-52 rounded-xl" />
                  ))}
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
                  {pricing.packages.map((p) => (
                    <SelectCard
                      key={p.key}
                      selected={pkgKey === p.key}
                      onClick={() => setPkgKey(pkgKey === p.key ? null : p.key)}
                      title={p.name}
                      price={p.price}
                      sub={p.days ? `~${p.days} working days` : null}
                      items={p.items}
                    />
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Add-ons" subtitle="One-off extras" icon={Puzzle} />
            <CardBody>
              {pricing.addons.length === 0 ? (
                <div className="text-sm text-fg-subtle">No add-ons defined. Add some in Settings → Pricing.</div>
              ) : (
                <div className="grid gap-2 md:grid-cols-2">
                  {pricing.addons.map((a) => {
                    const on = !!addons[a.key];
                    const perUnit = a.key === 'products' || /per\s*\d+/i.test(a.name || '');
                    return (
                      <div
                        key={a.key}
                        onClick={() => toggleAddon(a.key, !on)}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                          on ? 'border-accent/40 bg-accent-soft' : 'border-border hover:border-border-strong hover:bg-surface-2',
                        )}
                      >
                        <Checkbox checked={on} onChange={(v) => toggleAddon(a.key, v)} />
                        <span className="min-w-0 flex-1 text-[13px] text-fg">{a.name}</span>
                        {on && perUnit && (
                          <span onClick={(e) => e.stopPropagation()}>
                            <Qty value={addons[a.key]} onChange={(v) => setAddons((x) => ({ ...x, [a.key]: v }))} />
                          </span>
                        )}
                        <span className="num shrink-0 text-[13px] font-medium text-fg-muted">{fmtEur(a.price)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Maintenance" subtitle="Monthly plan, without VAT" icon={Wrench} />
            <CardBody>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
                {pricing.maintenance.map((m) => (
                  <SelectCard
                    key={m.key}
                    selected={maint === m.key}
                    onClick={() => setMaint(m.key)}
                    title={m.name}
                    price={m.price}
                    suffix={m.price ? '/ month' : null}
                    items={m.items}
                  />
                ))}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Discount & notes" icon={Percent} />
            <CardBody className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <Field label="Discount %" hint="Applied to the one-off amount.">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value === '' ? 0 : Math.max(0, Math.min(100, Number(e.target.value))))}
                  suffix={<span className="pr-1 text-xs">%</span>}
                />
              </Field>
              <Field label="Notes" hint="Added to the quote text (Greek).">
                <Textarea rows={3} value={notes} placeholder="π.χ. Περιλαμβάνεται φωτογράφιση 20 προϊόντων." onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </CardBody>
          </Card>
        </div>

        {/* Summary */}
        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <Card className="overflow-hidden">
            <div className="relative border-b border-border px-5 pb-4 pt-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-accent-gradient" />
              <div className="text-xs font-medium uppercase tracking-wide text-fg-subtle">Total with VAT</div>
              <div className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.03em] text-fg">{fmtEur(q.total, true)}</div>
              <div className="mt-2 text-[13px] text-fg-muted">
                {q.monthly > 0 ? (
                  <>
                    + <span className="num font-medium text-fg">{fmtEur(q.monthly)}</span>/month maintenance (+VAT)
                  </>
                ) : (
                  'No monthly maintenance'
                )}
              </div>
              {lead && <div className="mt-1 truncate text-xs text-fg-subtle">for {lead.name}</div>}
            </div>
            <div className="px-5 py-4">
              {q.pkg ? <Row label={q.pkg.name} value={fmtEur(q.pkgPrice)} /> : <Row label="No package selected" value="—" muted />}
              {q.addons.map((a) => (
                <Row key={a.key} label={`${a.name}${a.qty > 1 ? ` ×${a.qty}` : ''}`} value={fmtEur(a.line)} />
              ))}
              <div className="my-2 h-px bg-border" />
              <Row label="Subtotal" value={fmtEur(q.subtotal, true)} />
              {q.discountAmt > 0 && <Row label={`Discount ${q.discountPct}%`} value={`−${fmtEur(q.discountAmt, true)}`} negative />}
              <Row label="Net (without VAT)" value={fmtEur(q.net, true)} />
              <Row label={`VAT ${pricing.vat}%`} value={fmtEur(q.vatAmt, true)} />
              <div className="my-2 h-px bg-border" />
              <Row label="Total" value={fmtEur(q.total, true)} strong />
              {pricing.deposit_pct > 0 && <Row label={`Deposit ${pricing.deposit_pct}%`} value={fmtEur(q.deposit, true)} />}
              {q.monthly > 0 && <Row label="Monthly with VAT" value={`${fmtEur(q.monthlyVat, true)}/mo`} />}
              {q.pkg?.days ? (
                <div className="mt-2 flex items-center gap-1.5 text-xs text-fg-subtle">
                  <Clock size={12} /> Delivery in about {q.pkg.days} working days
                </div>
              ) : null}
            </div>
            <div className="space-y-2 border-t border-border bg-surface-2/40 px-5 py-4">
              <Button variant="primary" className="w-full justify-center" icon={Copy} onClick={() => copyText(text, 'Quote text copied')}>
                Copy quote text
              </Button>
              <Button className="w-full justify-center" icon={Save} loading={saving} disabled={!lead} onClick={saveToLead}>
                Save to lead
              </Button>
              <p className="text-[11.5px] leading-relaxed text-fg-subtle">
                {lead
                  ? `Saves deal value ${fmtEur(q.net)} (without VAT) and ${fmtEur(q.monthly)}/month to ${lead.name}, logs a quote on the timeline${
                      lead.status !== 'lost' && statusIndex(lead.status) < statusIndex('negotiating') ? ' and moves it to “In talks”' : ''
                    }.`
                  : 'Pick a lead above to save the quote to it. The deal value is stored without VAT.'}
              </p>
              {usingDefaults && !loading && (
                <Badge tone="neutral" size="sm">
                  Default prices
                </Badge>
              )}
            </div>
          </Card>

          <details className="card mt-4 overflow-hidden">
            <summary className="cursor-pointer select-none px-5 py-3 text-[13px] font-medium text-fg-muted hover:text-fg">Preview quote text</summary>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap border-t border-border px-5 py-4 font-sans text-[12.5px] leading-relaxed text-fg">{text}</pre>
          </details>
        </div>
      </div>
    </div>
  );
}
