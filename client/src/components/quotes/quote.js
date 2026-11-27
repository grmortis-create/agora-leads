// Quote maths + the Greek quote text.
import { DEFAULT_PRICING } from '@shared/constants.js';
import { fmtEur } from '@/lib/format.js';

export function normalizePricing(p) {
  const src = p && typeof p === 'object' ? p : {};
  return {
    currency: src.currency || DEFAULT_PRICING.currency,
    vat: Number.isFinite(Number(src.vat)) ? Number(src.vat) : DEFAULT_PRICING.vat,
    deposit_pct: Number.isFinite(Number(src.deposit_pct)) ? Number(src.deposit_pct) : DEFAULT_PRICING.deposit_pct,
    packages: Array.isArray(src.packages) && src.packages.length ? src.packages : DEFAULT_PRICING.packages,
    addons: Array.isArray(src.addons) ? src.addons : DEFAULT_PRICING.addons,
    maintenance: Array.isArray(src.maintenance) && src.maintenance.length ? src.maintenance : DEFAULT_PRICING.maintenance,
  };
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** state: { pkg, addons: {key: qty}, maint, discount } */
export function computeQuote(pricing, state) {
  const pkg = pricing.packages.find((p) => p.key === state.pkg) || null;
  const maint = pricing.maintenance.find((m) => m.key === state.maint) || null;
  const addons = pricing.addons
    .filter((a) => state.addons?.[a.key])
    .map((a) => ({ ...a, qty: Math.max(1, Number(state.addons[a.key]) || 1), line: (Number(a.price) || 0) * Math.max(1, Number(state.addons[a.key]) || 1) }));
  const pkgPrice = Number(pkg?.price) || 0;
  const addonsTotal = addons.reduce((s, a) => s + a.line, 0);
  const subtotal = pkgPrice + addonsTotal;
  const discountPct = Math.max(0, Math.min(100, Number(state.discount) || 0));
  const discountAmt = round2((subtotal * discountPct) / 100);
  const net = round2(subtotal - discountAmt);
  const vatAmt = round2((net * pricing.vat) / 100);
  const total = round2(net + vatAmt);
  const deposit = round2((total * pricing.deposit_pct) / 100);
  const monthly = Number(maint?.price) || 0;
  const monthlyVat = round2(monthly * (1 + pricing.vat / 100));
  return { pkg, maint, addons, pkgPrice, addonsTotal, subtotal, discountPct, discountAmt, net, vatAmt, total, deposit, monthly, monthlyVat };
}

const dateEl = new Intl.DateTimeFormat('el-GR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function quoteText({ lead, pricing, q, notes, profile = {} }) {
  const L = [];
  L.push(`Προσφορά για «${lead?.name || '…'}»`);
  L.push(`Ημερομηνία: ${dateEl.format(new Date())}`);
  L.push('');
  if (q.pkg) {
    L.push(`Πακέτο: ${q.pkg.name} — ${fmtEur(q.pkgPrice)}`);
    for (const it of q.pkg.items || []) L.push(`  • ${it}`);
    L.push('');
  }
  if (q.addons.length) {
    L.push('Επιπλέον υπηρεσίες:');
    for (const a of q.addons) L.push(`  • ${a.name}${a.qty > 1 ? ` (×${a.qty})` : ''} — ${fmtEur(a.line)}`);
    L.push('');
  }
  if (q.maint && q.monthly > 0) {
    L.push(`Συντήρηση: ${q.maint.name} — ${fmtEur(q.monthly)}/μήνα + ΦΠΑ`);
    for (const it of q.maint.items || []) L.push(`  • ${it}`);
    L.push('');
  }
  L.push(`Σύνολο: ${fmtEur(q.subtotal, true)}`);
  if (q.discountAmt > 0) L.push(`Έκπτωση ${q.discountPct}%: −${fmtEur(q.discountAmt, true)}`);
  L.push(`Σύνολο χωρίς ΦΠΑ: ${fmtEur(q.net, true)}`);
  L.push(`ΦΠΑ ${pricing.vat}%: ${fmtEur(q.vatAmt, true)}`);
  L.push(`Τελικό σύνολο: ${fmtEur(q.total, true)}`);
  if (pricing.deposit_pct > 0) L.push(`Προκαταβολή ${pricing.deposit_pct}%: ${fmtEur(q.deposit, true)} με την έναρξη, το υπόλοιπο με την παράδοση.`);
  if (q.pkg?.days) L.push(`Χρόνος παράδοσης: ~${q.pkg.days} εργάσιμες ημέρες από την παραλαβή του υλικού.`);
  if (notes?.trim()) {
    L.push('');
    L.push(`Σημειώσεις: ${notes.trim()}`);
  }
  L.push('');
  L.push('Η προσφορά ισχύει για 30 ημέρες.');
  const sig =
    profile.signature?.trim() ||
    [profile.my_name, profile.my_business, profile.my_phone, profile.my_email, profile.portfolio_url].filter(Boolean).join('\n');
  if (sig) {
    L.push('');
    L.push(sig);
  }
  return L.join('\n');
}
