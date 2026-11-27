import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Settings as SettingsIcon, UserRound, Bot, Search, MapPin, Send, Inbox, Megaphone, Receipt, FolderOpen, Save, RotateCcw, CircleAlert, Building2 } from 'lucide-react';
import { api } from '@/lib/api.js';
import { useOutbox } from '@/lib/status.jsx';
import { cn } from '@/lib/cn.js';
import { Button, PageHeader, Skeleton, ErrorState, Card, useConfirm } from '@/components/ui/index.js';
import { setIn } from '@/components/settings/form.jsx';
import { ProfileSection, SearchSection, GoogleSection, GemiSection, SmtpSection, ImapSection, OutreachSection, AboutSection } from '@/components/settings/sections.jsx';
import { AiSection } from '@/components/settings/AiSection.jsx';
import { PricingSection } from '@/components/settings/PricingSection.jsx';

const SECTIONS = [
  { key: 'profile', label: 'Profile', icon: UserRound, title: 'Profile', description: 'Who you are. Used in pitches, signatures and quotes.' },
  { key: 'ai', label: 'AI providers', icon: Bot, title: 'AI providers', description: 'Claude, Gemini, DeepSeek (opencode), API keys and local models.' },
  { key: 'search', label: 'Search', icon: Search, title: 'Search', description: 'Web search used to find social profiles and contacts.' },
  { key: 'google', label: 'Google Maps', icon: MapPin, title: 'Google Maps', description: 'Places API key for the Google Maps finder and PageSpeed.' },
  { key: 'gemi', label: 'ΓΕΜΗ', icon: Building2, title: 'ΓΕΜΗ', description: 'Key for the official business registry (new businesses).' },
  { key: 'smtp', label: 'E-mail sending', icon: Send, title: 'E-mail sending', description: 'SMTP account used to send e-mails.' },
  { key: 'imap', label: 'Reply detection', icon: Inbox, title: 'Reply detection', description: 'IMAP account checked for replies.' },
  { key: 'outreach', label: 'Outreach rules', icon: Megaphone, title: 'Outreach rules', description: 'Auto-send, limits, sending window, follow-ups and replies.' },
  { key: 'pricing', label: 'Pricing', icon: Receipt, title: 'Pricing', description: 'Packages, add-ons and maintenance plans for quotes.' },
  { key: 'about', label: 'About / data', icon: FolderOpen, title: 'About', description: 'Version and where your data lives.', readonly: true },
];
const KEYS = SECTIONS.map((s) => s.key);

const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Clean up a section before saving. */
function prepare(section, value) {
  if (section === 'pricing' && value) {
    const clean = (list = []) =>
      list.map((r) => ({
        ...r,
        price: Number(r.price) || 0,
        ...(r.days !== undefined ? { days: Number(r.days) || 0 } : {}),
        ...(Array.isArray(r.items) ? { items: r.items.map((s) => String(s).trim()).filter(Boolean) } : {}),
      }));
    return {
      ...value,
      vat: Number(value.vat) || 0,
      deposit_pct: Number(value.deposit_pct) || 0,
      packages: clean(value.packages),
      addons: clean(value.addons),
      maintenance: clean(value.maintenance),
    };
  }
  if (section === 'outreach' && value) {
    const n = (x, d) => (x === '' || x == null || Number.isNaN(Number(x)) ? d : Number(x));
    return {
      ...value,
      daily_limit: n(value.daily_limit, 20),
      min_delay_sec: n(value.min_delay_sec, 180),
      max_delay_sec: n(value.max_delay_sec, 480),
      follow_up_days: n(value.follow_up_days, 4),
      max_follow_ups: n(value.max_follow_ups, 1),
    };
  }
  if ((section === 'smtp' || section === 'imap') && value) {
    return { ...value, port: Number(value.port) || value.port, ...(section === 'imap' ? { poll_minutes: Number(value.poll_minutes) || 5 } : {}) };
  }
  return value;
}

export default function Settings() {
  const [sp, setSp] = useSearchParams();
  const confirm = useConfirm();
  const outbox = useOutbox();
  const section = KEYS.includes(sp.get('section')) ? sp.get('section') : 'profile';
  const [server, setServer] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await api.get('/settings');
      setServer(s);
      setDraft(structuredClone(s));
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const dirtyMap = useMemo(() => {
    const m = {};
    if (server && draft) for (const k of KEYS) m[k] = k !== 'about' && !eq(draft[k], server[k]);
    return m;
  }, [server, draft]);
  const dirty = !!dirtyMap[section];

  useEffect(() => {
    if (!Object.values(dirtyMap).some(Boolean)) return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirtyMap]);

  const discard = useCallback(
    (key = section) => setDraft((d) => ({ ...d, [key]: structuredClone(server?.[key]) })),
    [server, section],
  );

  const go = async (key) => {
    if (key === section) return;
    if (dirty) {
      const ok = await confirm({
        title: 'Discard unsaved changes?',
        body: `You have unsaved changes in ${SECTIONS.find((s) => s.key === section)?.label}.`,
        confirmText: 'Discard and continue',
        danger: true,
      });
      if (!ok) return;
      discard(section);
    }
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set('section', key);
        return n;
      },
      { replace: false },
    );
  };

  const save = async () => {
    if (!draft || !dirty) return;
    setSaving(true);
    try {
      const value = prepare(section, draft[section]);
      const next = await api.put('/settings', { [section]: value });
      const s = next && typeof next === 'object' && next[section] ? next : { ...server, [section]: value };
      setServer((prev) => ({ ...prev, ...s }));
      setDraft((d) => ({ ...d, [section]: structuredClone(s[section]) }));
      toast.success(`${SECTIONS.find((x) => x.key === section)?.label} saved`);
      if (section === 'outreach' || section === 'smtp' || section === 'imap') outbox?.refresh?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Ctrl+S
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const meta = server?.meta;
  const value = draft?.[section] || {};
  const onChange = (next) => setDraft((d) => ({ ...d, [section]: next }));
  const set = (path, v) => onChange(setIn(value, path, v));
  const current = SECTIONS.find((s) => s.key === section);
  const props = { value, set, onChange, meta, dirty, profile: server?.profile };

  let body;
  if (section === 'about') body = <AboutSection />;
  else if (loading && !draft) {
    body = (
      <div className="space-y-4">
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    );
  } else if (error && !draft) {
    body = (
      <Card>
        <ErrorState error={error} onRetry={load} title="Could not load settings" compact={false} />
      </Card>
    );
  } else {
    body = {
      profile: <ProfileSection {...props} />,
      ai: <AiSection {...props} />,
      search: <SearchSection {...props} />,
      google: <GoogleSection {...props} />,
      gemi: <GemiSection {...props} />,
      smtp: <SmtpSection {...props} />,
      imap: <ImapSection {...props} />,
      outreach: <OutreachSection {...props} />,
      pricing: <PricingSection {...props} />,
    }[section];
  }

  return (
    <div>
      <PageHeader icon={SettingsIcon} title="Settings" description="Everything is saved locally. Each section is saved on its own." />
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="self-start lg:sticky lg:top-20">
          <div className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECTIONS.map((s) => {
              const active = s.key === section;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => go(s.key)}
                  className={cn(
                    'flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] font-medium transition-colors',
                    active ? 'bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--border)]' : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                  )}
                >
                  <s.icon size={16} className={cn('shrink-0', active && 'text-accent')} strokeWidth={active ? 2.1 : 1.8} />
                  <span className="flex-1 truncate">{s.label}</span>
                  {dirtyMap[s.key] && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Unsaved changes" />}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="min-w-0">
          <div className="mb-4">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-fg">{current.title}</h2>
            <p className="mt-0.5 text-[13px] text-fg-muted">{current.description}</p>
          </div>
          <div className={cn(dirty && 'pb-24')}>{body}</div>

          {dirty && (
            <div className="sticky bottom-4 z-30 mt-4">
              <div className="animate-pop-in flex items-center gap-3 rounded-xl border border-border-strong bg-elevated px-4 py-3 shadow-[var(--shadow-pop)]">
                <CircleAlert size={16} className="shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1 text-[13.5px]">
                  <span className="font-medium text-fg">Unsaved changes</span>
                  <span className="ml-2 hidden text-fg-subtle sm:inline">in {current.label}</span>
                </div>
                <Button variant="ghost" icon={RotateCcw} onClick={() => discard()}>
                  Discard
                </Button>
                <Button variant="primary" icon={Save} loading={saving} onClick={save}>
                  Save
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
