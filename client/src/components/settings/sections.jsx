// Simple settings sections: Profile, Search, Google Maps, SMTP, IMAP, Outreach, About.
import { useState } from 'react';
import { UserRound, Search, MapPin, Send, MailCheck, Clock, Repeat, Inbox, FolderOpen, Copy, PlugZap, ShieldCheck, Gauge, Building2 } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useApi } from '@/lib/hooks.js';
import { copyText } from '@/lib/links.js';
import { fmtDateTime } from '@/lib/format.js';
import { useOutbox } from '@/lib/status.jsx';
import { Button, Field, Input, Select, Badge, ChipSelect, Skeleton, ErrorState } from '@/components/ui/index.js';
import { SectionCard, Grid, TextField, AreaField, NumberField, SecretField, SwitchRow, Help, ExtLink } from './form.jsx';

const secretSet = (meta, p) => !!meta?.secretsSet?.[p];

function TestResult({ result }) {
  if (!result) return null;
  return (
    <div
      className={
        result.ok
          ? 'rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-700 dark:text-emerald-300'
          : 'rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12.5px] text-red-600 dark:text-red-400'
      }
    >
      {result.ok ? result.message || 'Works.' : result.error || 'Failed.'}
    </div>
  );
}

/* ---------------- Profile ---------------- */
export function ProfileSection({ value: v, set }) {
  return (
    <div className="space-y-5">
      <SectionCard title="You and your business" description="Used in pitches ({{my_name}}, {{my_business}}…) and in quotes." icon={UserRound}>
        <Grid>
          <TextField label="My name" value={v.my_name} onChange={(x) => set('my_name', x)} placeholder="Γιώργος Παπαδόπουλος" />
          <TextField label="Business name" value={v.my_business} onChange={(x) => set('my_business', x)} placeholder="GP Web Studio" />
          <TextField label="E-mail" type="email" value={v.my_email} onChange={(x) => set('my_email', x)} placeholder="hello@example.gr" />
          <TextField label="Phone" value={v.my_phone} onChange={(x) => set('my_phone', x)} placeholder="69x xxx xxxx" />
          <TextField label="Portfolio URL" value={v.portfolio_url} onChange={(x) => set('portfolio_url', x)} placeholder="https://…" />
          <Field label="Default language" hint="Language for generated messages.">
            <Select
              value={v.default_language || 'el'}
              onChange={(e) => set('default_language', e.target.value)}
              options={[
                { value: 'el', label: 'Greek (el)' },
                { value: 'en', label: 'English (en)' },
              ]}
            />
          </Field>
          <AreaField
            className="md:col-span-2"
            label="Portfolio examples"
            hint="Example sites you built, one per line ({{portfolio_examples}})."
            value={v.portfolio_examples}
            onChange={(x) => set('portfolio_examples', x)}
            rows={3}
          />
          <AreaField
            className="md:col-span-2"
            label="Signature"
            hint="Added at the end of e-mails and quotes."
            value={v.signature}
            onChange={(x) => set('signature', x)}
            rows={4}
            placeholder={'Γιώργος Παπαδόπουλος\nWeb developer · 69x xxx xxxx'}
          />
        </Grid>
      </SectionCard>
    </div>
  );
}

/* ---------------- Search ---------------- */
export function SearchSection({ value: v, set, meta }) {
  return (
    <SectionCard title="Web search" description="Used to find Instagram / TikTok / Facebook profiles and contacts." icon={Search}>
      <Grid>
        <TextField
          className="md:col-span-2"
          label="Studio URL"
          hint="Local search + stealth fetch service (default http://127.0.0.1:8777)."
          value={v.studio_url}
          onChange={(x) => set('studio_url', x)}
        />
        <SecretField
          label="Brave Search API key"
          hint={<>Optional fallback. Free tier at <ExtLink href="https://brave.com/search/api/">brave.com/search/api</ExtLink>.</>}
          value={v.brave_api_key}
          onChange={(x) => set('brave_api_key', x)}
          isSet={secretSet(meta, 'search.brave_api_key')}
        />
        <TextField label="SearXNG URL" hint="Optional self-hosted SearXNG instance." value={v.searxng_url} onChange={(x) => set('searxng_url', x)} placeholder="http://127.0.0.1:8888" />
      </Grid>
    </SectionCard>
  );
}

/* ---------------- Google ---------------- */
export function GoogleSection({ value: v, set, meta }) {
  return (
    <SectionCard title="Google Maps (Places API)" description="Finds businesses with phone, rating, reviews and website status." icon={MapPin}>
      <div className="space-y-4">
        <SecretField
          label="Places API key"
          value={v.places_api_key}
          onChange={(x) => set('places_api_key', x)}
          isSet={secretSet(meta, 'google.places_api_key')}
        />
        <Help title="How to get a key">
          <ol className="list-decimal space-y-0.5 pl-4">
            <li>
              Open the <ExtLink href="https://console.cloud.google.com/">Google Cloud console</ExtLink> and create a project.
            </li>
            <li>
              Enable <b className="text-fg">Places API (New)</b> in <ExtLink href="https://console.cloud.google.com/apis/library/places.googleapis.com">APIs &amp; Services → Library</ExtLink> (a billing account is required).
            </li>
            <li>
              Go to <ExtLink href="https://console.cloud.google.com/apis/credentials">Credentials</ExtLink> → Create credentials → API key, and restrict it to the Places API.
            </li>
          </ol>
          <p>Google gives a free monthly usage credit that covers many searches for a freelancer. Set a budget alert in Billing so you are never surprised. OpenStreetMap search is always free.</p>
          <p>Also enable <b className="text-fg">PageSpeed Insights API</b> in the same project: then the website audit shows the real Google speed score on mobile.</p>
        </Help>
      </div>
    </SectionCard>
  );
}

/* ---------------- ΓΕΜΗ ---------------- */
export function GemiSection({ value: v, set, meta, dirty }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const r = await api.post('/finder/gemi-test');
      setResult(r?.ok ? { ok: true, message: `The key works.${r.total != null ? ` ${Number(r.total).toLocaleString('el-GR')} businesses in the registry.` : ''}${r.newest ? ` Newest: ${r.newest}.` : ''}` } : { ok: false, error: r?.error });
    } catch (e) {
      setResult({ ok: false, error: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <SectionCard title="ΓΕΜΗ open data (new businesses)" description="The official Greek business registry: newly founded companies with e-mail, website, address and activity." icon={Building2}>
      <div className="space-y-4">
        <SecretField label="API key" value={v?.api_key} onChange={(x) => set('api_key', x)} isSet={secretSet(meta, 'gemi.api_key')} />
        <div className="space-y-3">
          <Button icon={PlugZap} loading={busy} onClick={test} disabled={dirty}>
            {dirty ? 'Save first, then test' : 'Test the key'}
          </Button>
          <TestResult result={result} />
        </div>
        <Help title="How to get a free key">
          <ol className="list-decimal space-y-0.5 pl-4">
            <li>
              Open <ExtLink href="https://opendata.businessportal.gr/register">opendata.businessportal.gr/register</ExtLink> and fill in the form.
            </li>
            <li>The ΓΕΜΗ office approves the request and sends you the key by e-mail.</li>
            <li>Paste the key here, save, and push "Test the key".</li>
          </ol>
          <p>Doctors and other self-employed professionals are not in ΓΕΜΗ: use the "Doctors" tab in the Finder for them.</p>
        </Help>
      </div>
    </SectionCard>
  );
}

/* ---------------- SMTP ---------------- */
export function SmtpSection({ value: v, set, meta, dirty, profile }) {
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const r = await api.post('/settings/test-smtp', to ? { to } : {});
      setResult(r?.ok ? { ok: true, message: `Test e-mail sent to ${to || profile?.my_email || v.from_email || v.user || 'yourself'}.` } : { ok: false, error: r?.error });
    } catch (e) {
      setResult({ ok: false, error: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <SectionCard title="SMTP server" description="Outgoing e-mail. Auto-send and “Send now” use this account." icon={Send}>
        <Grid>
          <TextField label="Host" value={v.host} onChange={(x) => set('host', x)} placeholder="smtp.gmail.com" />
          <NumberField label="Port" value={v.port} onChange={(x) => set('port', x)} min={1} max={65535} hint="465 = SSL, 587 = STARTTLS" />
          <SwitchRow className="md:col-span-2" label="Use SSL/TLS (secure)" description="On for port 465. Off for 587 (STARTTLS is negotiated automatically)." checked={v.secure} onChange={(x) => set('secure', x)} />
          <TextField label="Username" value={v.user} onChange={(x) => set('user', x)} placeholder="you@gmail.com" autoComplete="off" />
          <SecretField label="Password / App Password" value={v.pass} onChange={(x) => set('pass', x)} isSet={secretSet(meta, 'smtp.pass')} />
          <TextField label="From name" value={v.from_name} onChange={(x) => set('from_name', x)} placeholder="Γιώργος · GP Web Studio" />
          <TextField label="From e-mail" type="email" value={v.from_email} onChange={(x) => set('from_email', x)} placeholder="Leave empty to use the username" />
        </Grid>
        <Help title="Gmail tip" className="mt-5">
          Turn on 2-step verification, then create an <b className="text-fg">App Password</b> at{' '}
          <ExtLink href="https://myaccount.google.com/apppasswords">myaccount.google.com/apppasswords</ExtLink> and paste the 16 characters above (your normal Gmail password will not work). Host smtp.gmail.com, port 465, secure on. Gmail allows about 500 e-mails/day; keep your daily limit low (20–40) to protect your reputation.
        </Help>
      </SectionCard>
      <SectionCard title="Send a test e-mail" description={dirty ? 'Save your changes first — the test uses the saved settings.' : 'Checks the connection and sends a short message.'} icon={MailCheck}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Send to" className="min-w-64 flex-1" hint="Empty = to yourself.">
            <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder={profile?.my_email || v.user || 'you@example.gr'} />
          </Field>
          <Button icon={Send} loading={busy} onClick={test} disabled={dirty} className="mb-5">
            Send test e-mail
          </Button>
        </div>
        <TestResult result={result} />
      </SectionCard>
    </div>
  );
}

/* ---------------- IMAP ---------------- */
export function ImapSection({ value: v, set, meta, dirty }) {
  const outbox = useOutbox();
  const s = outbox?.status;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const r = await api.post('/settings/test-imap');
      setResult(
        r?.ok
          ? { ok: true, message: `Connected${r.mailbox ? ` to ${r.mailbox}` : ''}${r.messages != null ? ` · ${r.messages} messages` : ''}.` }
          : { ok: false, error: r?.error },
      );
    } catch (e) {
      setResult({ ok: false, error: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <SectionCard
        title="Reply detection (IMAP)"
        description="Reads your inbox to detect replies from leads, classifies them with AI and stops follow-ups."
        icon={Inbox}
        actions={
          s ? (
            <Badge size="sm" tone={s.imap_error ? 'danger' : s.imap_configured ? 'success' : 'neutral'}>
              {s.imap_error ? 'Error' : s.imap_configured ? 'Configured' : 'Not configured'}
            </Badge>
          ) : null
        }
      >
        <div className="space-y-4">
          <SwitchRow label="Check for replies" description="Poll the mailbox every few minutes." checked={v.enabled} onChange={(x) => set('enabled', x)} />
          <Grid>
            <TextField label="Host" value={v.host} onChange={(x) => set('host', x)} placeholder="imap.gmail.com" />
            <NumberField label="Port" value={v.port} onChange={(x) => set('port', x)} min={1} max={65535} hint="993 = SSL" />
            <SwitchRow className="md:col-span-2" label="Use SSL/TLS (secure)" checked={v.secure} onChange={(x) => set('secure', x)} />
            <TextField label="Username" value={v.user} onChange={(x) => set('user', x)} placeholder="you@gmail.com" autoComplete="off" />
            <SecretField label="Password / App Password" value={v.pass} onChange={(x) => set('pass', x)} isSet={secretSet(meta, 'imap.pass')} />
            <NumberField label="Check every" value={v.poll_minutes} onChange={(x) => set('poll_minutes', x)} min={1} max={120} suffix="min" />
          </Grid>
          {s && (s.imap_last_check || s.imap_error) && (
            <div className="text-xs text-fg-subtle">
              {s.imap_last_check && <>Last check: {fmtDateTime(s.imap_last_check)}. </>}
              {s.imap_error && <span className="text-danger">Last error: {s.imap_error}</span>}
            </div>
          )}
          <Help>For Gmail use the same App Password as for SMTP, and make sure IMAP is enabled in Gmail settings → Forwarding and POP/IMAP.</Help>
        </div>
      </SectionCard>
      <SectionCard title="Test connection" description={dirty ? 'Save your changes first — the test uses the saved settings.' : 'Logs in and opens the inbox.'} icon={PlugZap}>
        <div className="space-y-3">
          <Button icon={PlugZap} loading={busy} onClick={test} disabled={dirty}>
            Test connection
          </Button>
          <TestResult result={result} />
        </div>
      </SectionCard>
    </div>
  );
}

/* ---------------- Outreach ---------------- */
const DAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

export function OutreachSection({ value: v, set }) {
  return (
    <div className="space-y-5">
      <SectionCard title="Sending" description="Only e-mail is ever sent automatically. DMs are always sent by you." icon={ShieldCheck}>
        <div className="space-y-3">
          <SwitchRow
            label="Auto-send queued e-mails"
            description="Same as the switch in the top bar. When off, nothing is sent unless you press Send."
            checked={v.auto_send}
            onChange={(x) => set('auto_send', x)}
          />
          <SwitchRow
            label="Require approval"
            description="Generated messages stay as drafts until you approve them in the Outbox."
            checked={v.require_approval}
            onChange={(x) => set('require_approval', x)}
          />
        </div>
      </SectionCard>

      <SectionCard title="Limits & pacing" description="Slow and human-like sending protects your e-mail reputation." icon={Gauge}>
        <Grid cols={3}>
          <NumberField label="Daily limit" value={v.daily_limit} onChange={(x) => set('daily_limit', x)} min={1} max={500} suffix="/day" />
          <NumberField label="Min delay" value={v.min_delay_sec} onChange={(x) => set('min_delay_sec', x)} min={10} suffix="sec" hint="Between two e-mails." />
          <NumberField label="Max delay" value={v.max_delay_sec} onChange={(x) => set('max_delay_sec', x)} min={10} suffix="sec" hint="A random pause in between." />
        </Grid>
        {Number(v.min_delay_sec) > Number(v.max_delay_sec) && <p className="mt-2 text-xs text-danger">Min delay is larger than max delay.</p>}
      </SectionCard>

      <SectionCard title="Sending window" description="E-mails go out only on these days and hours." icon={Clock}>
        <Grid>
          <Field label="Start">
            <Input type="time" value={v.window_start || ''} onChange={(e) => set('window_start', e.target.value)} className="num" />
          </Field>
          <Field label="End">
            <Input type="time" value={v.window_end || ''} onChange={(e) => set('window_end', e.target.value)} className="num" />
          </Field>
          <Field label="Days" className="md:col-span-2">
            <ChipSelect
              options={DAYS}
              value={v.days || []}
              onChange={(next) => set('days', DAYS.map((d) => d.value).filter((d) => next.includes(d)))}
            />
          </Field>
          <TextField label="Time zone" value={v.timezone} onChange={(x) => set('timezone', x)} placeholder="Europe/Athens" hint="IANA name, e.g. Europe/Athens." />
        </Grid>
      </SectionCard>

      <SectionCard title="Follow-ups" description="A short, polite reminder when there is no reply." icon={Repeat}>
        <div className="space-y-4">
          <SwitchRow label="Send follow-ups" checked={v.follow_up} onChange={(x) => set('follow_up', x)} />
          <Grid>
            <NumberField label="Wait" value={v.follow_up_days} onChange={(x) => set('follow_up_days', x)} min={1} max={60} suffix="days" />
            <NumberField label="Max follow-ups" value={v.max_follow_ups} onChange={(x) => set('max_follow_ups', x)} min={0} max={5} />
          </Grid>
          <SwitchRow label="Stop on reply" description="Cancel queued follow-ups as soon as the lead answers." checked={v.stop_on_reply} onChange={(x) => set('stop_on_reply', x)} />
        </div>
      </SectionCard>

      <SectionCard title="Replies" icon={Inbox}>
        <div className="space-y-3">
          <SwitchRow
            label="Classify replies with AI"
            description="Interested / not interested / question / auto-reply / unsubscribe, with a suggested status."
            checked={v.auto_classify_replies}
            onChange={(x) => set('auto_classify_replies', x)}
          />
          <SwitchRow
            label="Apply the suggested status automatically"
            description="Otherwise you apply it with one click in the Inbox."
            checked={v.auto_apply_reply_status}
            onChange={(x) => set('auto_apply_reply_status', x)}
          />
          <AreaField
            label="Unsubscribe line"
            hint="Added at the end of every e-mail."
            value={v.unsubscribe_text}
            onChange={(x) => set('unsubscribe_text', x)}
            rows={2}
          />
        </div>
      </SectionCard>
    </div>
  );
}

/* ---------------- About ---------------- */
export function AboutSection() {
  const { data, error, loading, refetch } = useApi('/system');
  return (
    <SectionCard title="About / data folder" description="Everything is stored locally on this computer." icon={FolderOpen}>
      {loading && !data ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          <Grid>
            <div>
              <div className="text-xs text-fg-subtle">Agora Leads</div>
              <div className="num mt-0.5 text-sm font-medium text-fg">v{data?.version || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-fg-subtle">Node.js</div>
              <div className="num mt-0.5 text-sm font-medium text-fg">{data?.node || '—'}</div>
            </div>
          </Grid>
          <Field label="Data folder" hint="Database, settings and logs. Back up this folder to keep your leads.">
            <div className="flex gap-2">
              <Input readOnly value={data?.data_dir || ''} className="flex-1 font-mono text-[12.5px]" />
              <Button icon={Copy} onClick={() => copyText(data?.data_dir || '', 'Path copied')} disabled={!data?.data_dir}>
                Copy
              </Button>
            </div>
          </Field>
        </div>
      )}
    </SectionCard>
  );
}
