import { useState } from 'react';
import { toast } from 'sonner';
import {
  Phone,
  Mail,
  Globe,
  MapPin,
  Copy,
  ExternalLink,
  Search,
  Sparkles,
  ContactRound,
  Building2,
  Tag,
  ChevronDown,
  ChevronRight,
  Plus,
  ShieldCheck,
  ShieldQuestion,
  ShieldX,
} from 'lucide-react';
import { CATEGORIES, PROOF_LABELS } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { useJob } from '@/lib/status.jsx';
import { cn } from '@/lib/cn.js';
import {
  copyText,
  telLink,
  waLink,
  viberLink,
  igLink,
  fbUrl,
  ttLink,
  webUrl,
  mapsLink,
  cleanHandle,
  whatsappNumber,
} from '@/lib/links.js';
import { Button, Checkbox, Badge, InstagramIcon, FacebookIcon, TikTokIcon, WhatsAppIcon, ViberIcon } from '@/components/ui/index.js';
import { JobProgress, JobLogView, JobStatusBadge } from '@/components/JobLog.jsx';
import { Section, InlineText, IconAction } from './Section.jsx';

function Row({ icon: Icon, label, children, actions, proof }) {
  return (
    <div className="group flex min-h-9 items-center gap-2 border-b border-border/70 py-1 last:border-b-0">
      <div className="flex w-[104px] shrink-0 items-center gap-2 text-[12.5px] text-fg-subtle">
        <Icon size={14} className="shrink-0" />
        <span className="truncate">{label}</span>
        {proof && (
          <span title={`Proven: ${PROOF_LABELS[proof.proof] || proof.proof}${proof.detail ? ` (${proof.detail})` : ''}`} className="shrink-0 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck size={12} />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
      {actions && <div className="flex shrink-0 items-center">{actions}</div>}
    </div>
  );
}

const FIELD_LABEL = {
  email: 'Email',
  phone: 'Phone',
  website: 'Website',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
  contact_person: 'Contact',
  address: 'Address',
};

export function ContactCard({ lead, onPatch, onReload }) {
  const [useAI, setUseAI] = useState(true);
  const [jobId, setJobId] = useState(null);
  const [starting, setStarting] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showFound, setShowFound] = useState(false);

  const { job, running } = useJob(jobId, {
    onDone: (j) => {
      const r = j?.result;
      if (j?.status === 'done') {
        const filled = r?.filled || [];
        const removed = r?.removed || [];
        toast.success(
          [filled.length ? `Proven: ${filled.map((f) => FIELD_LABEL[f] || f).join(', ')}` : 'Nothing new proven', removed.length ? `Removed without proof: ${removed.map((x) => FIELD_LABEL[x.field] || x.field).join(', ')}` : ''].filter(Boolean).join(' · '),
        );
        if (r?.found?.length) setShowFound(true);
      } else if (j?.status === 'error') toast.error(j.error || 'Contact search failed');
      onReload?.();
    },
  });

  const save = (field) => async (v) => {
    let val = v;
    if (val && (field === 'instagram' || field === 'tiktok')) val = cleanHandle(val);
    if (val && field === 'whatsapp') val = String(val).replace(/\D/g, '');
    await onPatch({ [field]: val });
  };

  const findContacts = async () => {
    setStarting(true);
    try {
      const r = await api.post(`/leads/${lead.id}/enrich`, { ai: useAI });
      if (r?.job_id) {
        setJobId(r.job_id);
        setShowLog(false);
      } else toast.success('Contact search started');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStarting(false);
    }
  };

  const found = lead.extra?.found || [];
  const proofs = lead.extra?.identity?.fields || {};
  const proofOf = (f) => (lead[f] && proofs[f] && String(proofs[f].value).toLowerCase() === String(lead[f]).toLowerCase() ? proofs[f] : null);
  const need = lead.extra?.need;
  const notProven = found.filter((f) => f.unverified).length;
  const wa = waLink(lead);
  const viber = viberLink(lead);
  const maps = mapsLink(lead);
  const busy = starting || running;

  return (
    <Section
      title="Contact"
      icon={ContactRound}
      actions={
        <div className="flex items-center gap-2">
          <Checkbox checked={useAI} onChange={setUseAI} label="Check with Claude" disabled={busy} />
          <Button size="xs" variant="secondary" icon={useAI ? Sparkles : Search} loading={busy} onClick={findContacts}>
            {busy ? 'Searching…' : 'Find contacts'}
          </Button>
        </div>
      }
    >
      {job && (
        <div className="mb-3 rounded-lg border border-border bg-surface-2/50 p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button onClick={() => setShowLog((s) => !s)} className="flex min-w-0 items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg">
              {showLog ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span className="truncate">{job.title || 'Finding contacts'}</span>
            </button>
            <JobStatusBadge status={job.status} size="sm" />
          </div>
          <JobProgress job={job} height={4} />
          {(showLog || job.status === 'error') && <JobLogView log={job.log} className="mt-2" maxHeight={160} />}
          {!showLog && job.log?.length > 0 && job.status === 'running' && (
            <div className="mt-1.5 truncate text-[11.5px] text-fg-subtle">{job.log[job.log.length - 1]?.msg}</div>
          )}
        </div>
      )}

      {need?.reason_el && (
        <div className="mb-3 rounded-lg border border-border bg-surface-2/40 px-3 py-2 text-[12.5px] leading-relaxed text-fg-muted" lang="el">
          <span className="font-medium text-fg">Need for a site {need.score}/5:</span> {need.reason_el}
        </div>
      )}
      {lead.extra?.deep?.facts?.length > 0 && (
        <div className="mb-3 rounded-lg border border-border bg-surface-2/40 px-3 py-2 text-[12.5px] leading-relaxed text-fg-muted" lang="el">
          <div className="mb-1 font-medium text-fg">Facts Claude found (check them before you use them)</div>
          <ul className="list-disc space-y-0.5 pl-4">
            {lead.extra.deep.facts.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
          {lead.extra.deep.person?.name && (
            <div className="mt-1">
              Person: {lead.extra.deep.person.name}
              {lead.extra.deep.person.role ? ` (${lead.extra.deep.person.role})` : ''}
              {lead.extra.deep.person.confirmed ? '' : ' · not confirmed'}
            </div>
          )}
        </div>
      )}
      <div>
        <Row
          icon={Phone}
          label="Phone"
          proof={proofOf('phone')}
          actions={
            lead.phone && (
              <>
                <IconAction icon={Phone} href={telLink(lead.phone)} label="Call" />
                <IconAction icon={Copy} onClick={() => copyText(lead.phone, 'Phone copied')} label="Copy" />
                {wa && <IconAction icon={WhatsAppIcon} href={wa} label="WhatsApp" />}
                {viber && <IconAction icon={ViberIcon} href={viber} label="Viber" target="_self" />}
              </>
            )
          }
        >
          <InlineText value={lead.phone} onSave={save('phone')} placeholder="Add phone" display={<span className="num">{lead.phone}</span>} />
        </Row>
        <Row
          icon={WhatsAppIcon}
          label="WhatsApp"
          actions={wa && <IconAction icon={ExternalLink} href={wa} label="Open WhatsApp" />}
        >
          <InlineText
            value={lead.whatsapp}
            onSave={save('whatsapp')}
            placeholder={whatsappNumber(lead) ? `+${whatsappNumber(lead)} (from mobile)` : 'Add number (30…)'}
            display={lead.whatsapp ? <span className="num">+{lead.whatsapp}</span> : null}
          />
        </Row>
        <Row
          icon={Mail}
          label="Email"
          proof={proofOf('email')}
          actions={
            lead.email && (
              <>
                <IconAction icon={Copy} onClick={() => copyText(lead.email, 'Email copied')} label="Copy" />
                <IconAction icon={Mail} href={`mailto:${lead.email}`} label="Write e-mail" />
              </>
            )
          }
        >
          <InlineText value={lead.email} onSave={save('email')} placeholder="Add e-mail" type="email" />
        </Row>
        <Row icon={Globe} label="Website" proof={proofOf('website')} actions={lead.website && <IconAction icon={ExternalLink} href={webUrl(lead.website)} label="Open website" />}>
          <InlineText value={lead.website} onSave={save('website')} placeholder="Add website" display={String(lead.website || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} />
        </Row>
        <Row icon={InstagramIcon} label="Instagram" proof={proofOf('instagram')} actions={lead.instagram && <IconAction icon={ExternalLink} href={igLink(lead.instagram)} label="Open Instagram" />}>
          <InlineText value={lead.instagram} onSave={save('instagram')} placeholder="Add handle" display={lead.instagram ? `@${cleanHandle(lead.instagram)}` : null} />
        </Row>
        <Row icon={FacebookIcon} label="Facebook" proof={proofOf('facebook')} actions={lead.facebook && <IconAction icon={ExternalLink} href={fbUrl(lead.facebook)} label="Open Facebook" />}>
          <InlineText
            value={lead.facebook}
            onSave={save('facebook')}
            placeholder="Add page URL"
            display={String(lead.facebook || '').replace(/^https?:\/\/(www\.|m\.)?facebook\.com\//, 'fb/')}
          />
        </Row>
        <Row icon={TikTokIcon} label="TikTok" proof={proofOf('tiktok')} actions={lead.tiktok && <IconAction icon={ExternalLink} href={ttLink(lead.tiktok)} label="Open TikTok" />}>
          <InlineText value={lead.tiktok} onSave={save('tiktok')} placeholder="Add handle" display={lead.tiktok ? `@${cleanHandle(lead.tiktok)}` : null} />
        </Row>
        <Row icon={MapPin} label="Address" actions={maps && <IconAction icon={ExternalLink} href={maps} label="Google Maps" />}>
          <InlineText value={lead.address} onSave={save('address')} placeholder="Add address" />
        </Row>
        <Row icon={Building2} label="City / area">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <InlineText value={lead.city} onSave={save('city')} placeholder="City" />
            <span className="text-fg-subtle">/</span>
            <InlineText value={lead.area} onSave={save('area')} placeholder="Area" />
          </div>
        </Row>
        <Row icon={Tag} label="Category">
          <CategorySelect value={lead.category} onChange={(v) => onPatch({ category: v || null })} />
        </Row>
        {(lead.rating != null || lead.followers != null) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-xs text-fg-subtle">
            {lead.rating != null && (
              <span>
                ★ <span className="num font-medium text-fg-muted">{lead.rating}</span>
                {lead.reviews != null && <span className="num"> · {lead.reviews} reviews</span>}
              </span>
            )}
            {lead.followers != null && (
              <span>
                <span className="num font-medium text-fg-muted">{Number(lead.followers).toLocaleString('en-US')}</span> followers
              </span>
            )}
          </div>
        )}
      </div>

      {found.length > 0 && (
        <div className="mt-3 rounded-lg border border-border bg-surface-2/40">
          <button onClick={() => setShowFound((s) => !s)} className="flex w-full items-center gap-1.5 px-3 py-2 text-xs font-medium text-fg-muted hover:text-fg">
            {showFound ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            Checked contacts
            <span className="num rounded-full bg-surface-3 px-1.5 text-[10.5px]">{found.length}</span>
            {notProven > 0 && <span className="text-[11px] font-normal text-fg-subtle">{notProven} without proof</span>}
          </button>
          {showFound && (
            <ul className="space-y-1 px-3 pb-2.5">
              {found.map((f, i) => {
                const current = lead[f.field];
                const isUsed = current && String(current).toLowerCase() === String(f.value).toLowerCase();
                return (
                  <li key={`${f.field}-${f.value}-${i}`} className="flex items-center gap-2 text-[12.5px]">
                    <span title={f.rejected ? `Rejected: ${f.why || ''}` : f.unverified ? `No proof: ${f.why || ''}` : PROOF_LABELS[f.source] || f.source} className={cn('shrink-0', f.rejected ? 'text-red-500' : f.unverified ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400')}>
                      {f.rejected ? <ShieldX size={13} /> : f.unverified ? <ShieldQuestion size={13} /> : <ShieldCheck size={13} />}
                    </span>
                    <Badge size="sm" tone="neutral" className="w-[74px] justify-center">
                      {FIELD_LABEL[f.field] || f.field}
                    </Badge>
                    <span className={cn('min-w-0 flex-1 truncate', f.rejected ? 'text-fg-subtle line-through' : 'text-fg')} title={f.why ? `${f.value}: ${f.why}` : f.value}>
                      {f.value}
                    </span>
                    <span className="max-w-[120px] shrink-0 truncate text-[11px] text-fg-subtle" title={f.why || PROOF_LABELS[f.source] || f.source}>
                      {f.rejected ? 'rejected' : f.unverified ? 'no proof' : 'proven'}
                    </span>
                    {isUsed ? (
                      <span className="w-12 shrink-0 text-right text-[11px] text-emerald-600 dark:text-emerald-400">in use</span>
                    ) : f.rejected ? (
                      <span className="w-12 shrink-0" />
                    ) : (
                      FIELD_LABEL[f.field] && (
                        <button
                          onClick={() => onPatch({ [f.field]: f.value }).catch(() => {})}
                          title="I checked this myself: put it on the lead"
                          className={cn('inline-flex w-12 shrink-0 items-center justify-end gap-0.5 text-[11px] font-medium text-accent hover:underline')}
                        >
                          <Plus size={11} /> Use
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Section>
  );
}

function CategorySelect({ value, onChange }) {
  const known = CATEGORIES.some((c) => c.key === value);
  return (
    <select
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      className="h-7 min-w-0 flex-1 cursor-pointer rounded-md border border-transparent bg-transparent px-1 text-[13px] text-fg outline-none hover:border-border hover:bg-surface-2 focus:border-accent/50"
    >
      <option value="">No category</option>
      {!known && value && <option value={value}>{value}</option>}
      {CATEGORIES.map((c) => (
        <option key={c.key} value={c.key}>
          {c.label}
        </option>
      ))}
    </select>
  );
}

export default ContactCard;
