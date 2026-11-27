// Pricing editor: packages, add-ons, maintenance plans.
import { Package, Puzzle, Wrench, Plus, Trash2, RotateCcw, Receipt } from 'lucide-react';
import { DEFAULT_PRICING } from '@shared/constants.js';
import { Button, Field, Input, Textarea, useConfirm } from '@/components/ui/index.js';
import { SectionCard, Grid, TextField, NumberField } from './form.jsx';

const slug = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);

const uniqueKey = (list, base) => {
  let k = base || 'item';
  let i = 2;
  const keys = new Set(list.map((x) => x.key));
  while (keys.has(k)) k = `${base || 'item'}_${i++}`;
  return k;
};

const itemsToText = (items) => (Array.isArray(items) ? items.join('\n') : '');
const textToItems = (t) =>
  String(t || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

function RowShell({ children, onRemove, index }) {
  return (
    <div className="group relative rounded-xl border border-border bg-surface-2/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="num text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">#{index + 1}</span>
        <Button size="icon-sm" variant="ghost" onClick={onRemove} aria-label="Remove">
          <Trash2 size={14} />
        </Button>
      </div>
      {children}
    </div>
  );
}

export function PricingSection({ value: v, onChange }) {
  const confirm = useConfirm();
  const pricing = { ...DEFAULT_PRICING, ...(v || {}) };
  const update = (key, list) => onChange({ ...pricing, [key]: list });
  const editRow = (key, i, patch) => update(key, pricing[key].map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const removeRow = (key, i) => update(key, pricing[key].filter((_, j) => j !== i));
  const addRow = (key, row) => update(key, [...(pricing[key] || []), { ...row, key: uniqueKey(pricing[key] || [], row.key) }]);
  // Keep a stable key; only derive it from the name while it is still a placeholder.
  const rename = (key, i, name) => {
    const r = pricing[key][i];
    const patch = { name };
    if (!r.key || /^new_/.test(r.key)) patch.key = uniqueKey(pricing[key].filter((_, j) => j !== i), slug(name) || r.key);
    editRow(key, i, patch);
  };

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset prices to the defaults?',
      body: 'Packages, add-ons and maintenance plans are replaced by the built-in defaults. Press Save afterwards to keep it.',
      confirmText: 'Reset',
      danger: true,
    });
    if (ok) onChange(structuredClone(DEFAULT_PRICING));
  };

  return (
    <div className="space-y-5">
      <SectionCard
        title="General"
        description="Prices are entered without VAT. Used by the Quotes calculator."
        icon={Receipt}
        actions={
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset}>
            Reset to defaults
          </Button>
        }
      >
        <Grid cols={3}>
          <TextField label="Currency" value={pricing.currency} onChange={(x) => onChange({ ...pricing, currency: x })} />
          <NumberField label="VAT" value={pricing.vat} onChange={(x) => onChange({ ...pricing, vat: x })} min={0} max={50} suffix="%" />
          <NumberField label="Deposit" value={pricing.deposit_pct} onChange={(x) => onChange({ ...pricing, deposit_pct: x })} min={0} max={100} suffix="%" hint="Asked before you start." />
        </Grid>
      </SectionCard>

      <SectionCard
        title="Packages"
        description="One line per item in the list."
        icon={Package}
        actions={
          <Button size="sm" icon={Plus} onClick={() => addRow('packages', { key: 'new_package', name: 'New package', price: 0, days: 7, items: [] })}>
            Add package
          </Button>
        }
      >
        <div className="grid gap-3 xl:grid-cols-2">
          {pricing.packages.map((p, i) => (
            <RowShell key={p.key || i} index={i} onRemove={() => removeRow('packages', i)}>
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_110px_90px]">
                <Field label="Name">
                  <Input value={p.name ?? ''} onChange={(e) => rename('packages', i, e.target.value)} />
                </Field>
                <NumberField label="Price €" value={p.price} onChange={(x) => editRow('packages', i, { price: x })} min={0} step={10} />
                <NumberField label="Days" value={p.days} onChange={(x) => editRow('packages', i, { days: x })} min={0} />
              </div>
              <Field label="Items" className="mt-3">
                <Textarea rows={4} value={itemsToText(p.items)} onChange={(e) => editRow('packages', i, { items: e.target.value.split('\n') })} onBlur={(e) => editRow('packages', i, { items: textToItems(e.target.value) })} />
              </Field>
            </RowShell>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Add-ons"
        icon={Puzzle}
        actions={
          <Button size="sm" icon={Plus} onClick={() => addRow('addons', { key: 'new_addon', name: 'New add-on', price: 0 })}>
            Add add-on
          </Button>
        }
      >
        <div className="space-y-2">
          {pricing.addons.length === 0 && <div className="text-sm text-fg-subtle">No add-ons.</div>}
          {pricing.addons.map((a, i) => (
            <div key={a.key || i} className="grid items-center gap-2 md:grid-cols-[minmax(0,1fr)_130px_auto]">
              <Input value={a.name ?? ''} onChange={(e) => rename('addons', i, e.target.value)} aria-label="Add-on name" />
              <Input
                type="number"
                min={0}
                step={10}
                value={a.price ?? ''}
                onChange={(e) => editRow('addons', i, { price: e.target.value === '' ? '' : Number(e.target.value) })}
                suffix={<span className="pr-1 text-xs">€</span>}
                aria-label="Price"
                className="num"
              />
              <Button size="icon" variant="ghost" onClick={() => removeRow('addons', i)} aria-label="Remove">
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Maintenance plans"
        description="Monthly price without VAT."
        icon={Wrench}
        actions={
          <Button size="sm" icon={Plus} onClick={() => addRow('maintenance', { key: 'new_plan', name: 'New plan', price: 0, items: [] })}>
            Add plan
          </Button>
        }
      >
        <div className="grid gap-3 xl:grid-cols-2">
          {pricing.maintenance.map((m, i) => (
            <RowShell key={m.key || i} index={i} onRemove={() => removeRow('maintenance', i)}>
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_130px]">
                <Field label="Name">
                  <Input value={m.name ?? ''} onChange={(e) => rename('maintenance', i, e.target.value)} />
                </Field>
                <NumberField label="€ / month" value={m.price} onChange={(x) => editRow('maintenance', i, { price: x })} min={0} />
              </div>
              <Field label="Items" className="mt-3">
                <Textarea rows={3} value={itemsToText(m.items)} onChange={(e) => editRow('maintenance', i, { items: e.target.value.split('\n') })} onBlur={(e) => editRow('maintenance', i, { items: textToItems(e.target.value) })} />
              </Field>
            </RowShell>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

export default PricingSection;
