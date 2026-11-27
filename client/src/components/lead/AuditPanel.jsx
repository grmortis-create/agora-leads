import { useState } from 'react';
import { toast } from 'sonner';
import { ScanSearch, Lock, LockOpen, Timer, HardDrive, Calendar, ShoppingCart, CalendarCheck, ExternalLink, Globe } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useElapsed } from '@/lib/hooks.js';
import { timeAgo } from '@/lib/format.js';
import { webUrl } from '@/lib/links.js';
import { cn } from '@/lib/cn.js';
import { Button, WebsiteBadge, Badge, ProgressBar, SeverityDot, EmptyState } from '@/components/ui/index.js';
import { Section } from './Section.jsx';

export function oldnessColor(v) {
  if (v >= 70) return '#ef4444';
  if (v >= 45) return '#f59e0b';
  if (v >= 25) return '#eab308';
  return '#22c55e';
}
export function oldnessLabel(v) {
  if (v >= 80) return 'Ancient';
  if (v >= 60) return 'Old';
  if (v >= 40) return 'Dated';
  if (v >= 20) return 'Fairly recent';
  return 'Modern';
}

const SEV_ORDER = { high: 0, medium: 1, low: 2 };
const fmtBytes = (b) => (b == null ? '—' : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

function Fact({ icon: Icon, label, value, tone }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2/50 px-2.5 py-1.5">
      <Icon size={13} className={cn('shrink-0', tone === 'bad' ? 'text-red-500' : tone === 'good' ? 'text-emerald-500' : 'text-fg-subtle')} />
      <div className="min-w-0">
        <div className="text-[10.5px] uppercase tracking-wide text-fg-subtle">{label}</div>
        <div className="num truncate text-[12.5px] font-medium text-fg">{value}</div>
      </div>
    </div>
  );
}

/** Compact summary for the overview tab. */
export function AuditSummary({ lead, onOpen }) {
  const a = lead.audit;
  if (!lead.website) return null;
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-left shadow-[var(--shadow-card)] transition-colors hover:border-border-strong"
    >
      <ScanSearch size={15} className="shrink-0 text-fg-subtle" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-fg">Website audit</div>
        <div className="truncate text-xs text-fg-subtle">
          {a ? `${a.findings?.length || 0} findings · checked ${timeAgo(a.checked_at)}` : 'Not audited yet: check how old the website is'}
        </div>
      </div>
      {a && a.oldness != null && (
        <div className="flex w-28 shrink-0 flex-col gap-1">
          <div className="flex justify-between text-[11px] text-fg-subtle">
            <span>{oldnessLabel(a.oldness)}</span>
            <span className="num">{a.oldness}</span>
          </div>
          <ProgressBar value={a.oldness} color={oldnessColor(a.oldness)} height={4} />
        </div>
      )}
      <WebsiteBadge status={a?.verdict || lead.website_status} size="sm" />
    </button>
  );
}

export function AuditPanel({ lead, onLead }) {
  const [busy, setBusy] = useState(false);
  const elapsed = useElapsed(busy);
  const a = lead.audit;

  const run = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/leads/${lead.id}/audit`);
      if (r?.lead) onLead(r.lead);
      toast.success(`Audit done · ${r?.lead?.audit?.findings?.length ?? 0} findings`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!lead.website) {
    return (
      <Section title="Website audit" icon={ScanSearch}>
        <EmptyState
          compact
          icon={Globe}
          title="No website to audit"
          description={
            lead.website_status === 'social_only'
              ? 'This business lives on social media only: a strong opportunity for a first website.'
              : 'Add a website URL in the contact card to check how old it is.'
          }
        />
      </Section>
    );
  }

  const findings = [...(a?.findings || [])].sort((x, y) => (SEV_ORDER[x.severity] ?? 3) - (SEV_ORDER[y.severity] ?? 3));
  const tech = a?.tech ? Object.entries(a.tech).filter(([, v]) => v) : [];

  return (
    <Section
      title="Website audit"
      icon={ScanSearch}
      subtitle={a?.checked_at ? `checked ${timeAgo(a.checked_at)}` : null}
      actions={
        <Button size="xs" variant={a ? 'secondary' : 'primary'} icon={ScanSearch} loading={busy} onClick={run}>
          {busy ? `Auditing… ${elapsed.toFixed(0)}s` : a ? 'Re-audit' : 'Audit website'}
        </Button>
      }
    >
      {!a ? (
        <div className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center">
          <div className="text-[13px] font-medium text-fg">Not audited yet</div>
          <p className="mt-1 text-xs leading-relaxed text-fg-subtle">
            Checks speed, HTTPS, mobile friendliness, CMS and copyright year (takes up to 25 s). The findings feed into the AI pitch.
          </p>
          <a href={webUrl(lead.website)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline">
            {lead.website} <ExternalLink size={11} />
          </a>
        </div>
      ) : (
        <div className={cn('space-y-4 transition-opacity', busy && 'opacity-60')}>
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-xs text-fg-subtle">Oldness</span>
                <span className="text-[13px] font-semibold text-fg">
                  {oldnessLabel(a.oldness ?? 0)} <span className="num font-normal text-fg-subtle">· {a.oldness ?? 0}/100</span>
                </span>
              </div>
              <div className="relative">
                <ProgressBar value={a.oldness ?? 0} color={oldnessColor(a.oldness ?? 0)} height={8} />
              </div>
              <div className="mt-1 flex justify-between text-[10.5px] text-fg-subtle">
                <span>Modern</span>
                <span>Ancient</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-[10.5px] uppercase tracking-wide text-fg-subtle">Verdict</span>
              <WebsiteBadge status={a.verdict || lead.website_status} />
            </div>
          </div>

          {(a.title || a.final_url) && (
            <div className="min-w-0 rounded-lg bg-surface-2/50 px-3 py-2">
              {a.title && <div className="truncate text-[13px] font-medium text-fg">{a.title}</div>}
              {a.description && <div className="line-clamp-2 text-xs text-fg-muted">{a.description}</div>}
              <a href={a.final_url || webUrl(a.url)} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[11.5px] text-accent hover:underline">
                <span className="truncate">{a.final_url || a.url}</span> <ExternalLink size={10} className="shrink-0" />
              </a>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <Fact icon={a.https ? Lock : LockOpen} label="HTTPS" value={a.https ? 'Yes' : 'No'} tone={a.https ? 'good' : 'bad'} />
            <Fact icon={Timer} label="Load" value={a.ms != null ? `${(a.ms / 1000).toFixed(1)} s` : '—'} tone={a.ms > 3000 ? 'bad' : a.ms ? 'good' : undefined} />
            <Fact icon={HardDrive} label="Size" value={fmtBytes(a.bytes)} tone={a.bytes > 3e6 ? 'bad' : undefined} />
            <Fact icon={Calendar} label="Copyright" value={a.copyright_year || '—'} tone={a.copyright_year && a.copyright_year < new Date().getFullYear() - 3 ? 'bad' : undefined} />
            <Fact icon={ShoppingCart} label="Shop" value={a.has_shop ? 'Yes' : 'No'} />
            <Fact icon={CalendarCheck} label="Booking" value={a.has_booking ? 'Yes' : 'No'} />
          </div>
          {a.status != null && !a.ok && (
            <div className="rounded-lg border border-red-500/25 bg-red-500/8 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              The site answered with HTTP {a.status || 'no response'}.
            </div>
          )}

          {tech.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs text-fg-subtle">Technology</div>
              <div className="flex flex-wrap gap-1.5">
                {tech.map(([k, v]) => (
                  <Badge key={k} size="sm" tone="neutral">
                    <span className="text-fg-subtle">{k}</span> <span className="text-fg">{String(v)}</span>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-fg-subtle">
              <span>Findings</span>
              <span className="num">{findings.length}</span>
            </div>
            {findings.length === 0 ? (
              <div className="text-xs text-fg-subtle">No issues found.</div>
            ) : (
              <ul className="space-y-1.5">
                {findings.map((f, i) => (
                  <li key={f.key || i} className="flex gap-2.5 rounded-lg px-1 py-0.5">
                    <SeverityDot severity={f.severity} />
                    <div className="min-w-0">
                      <div className="text-[13px] text-fg">{f.label}</div>
                      {f.label_el && <div className="text-xs text-fg-subtle">{f.label_el}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}

export default AuditPanel;
