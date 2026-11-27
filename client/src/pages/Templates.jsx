import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FileText, Plus, Copy, Trash2, Save, Sparkles, Eye, Wand2, Search, RotateCcw, Braces } from 'lucide-react';
import { CHANNELS, TEMPLATE_VARIABLES } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { useApi, useElapsed } from '@/lib/hooks.js';
import { channelLabel, wordCount, fmtDateShort } from '@/lib/format.js';
import { copyText } from '@/lib/links.js';
import { cn } from '@/lib/cn.js';
import {
  Button,
  Input,
  Textarea,
  Field,
  Select,
  Switch,
  Badge,
  Card,
  CardHeader,
  CardBody,
  Tabs,
  EmptyState,
  ErrorState,
  Skeleton,
  PageHeader,
  ChannelIcon,
  useConfirm,
} from '@/components/ui/index.js';
import { LeadPicker } from '@/components/templates/LeadPicker.jsx';

const KIND_OPTIONS = [
  { value: 'first', label: 'First message' },
  { value: 'followup', label: 'Follow-up' },
];
const AUDIENCE_OPTIONS = [
  { value: 'any', label: 'Any lead' },
  { value: 'no_website', label: 'No website' },
  { value: 'old_website', label: 'Old website' },
];
const LANG_OPTIONS = [
  { value: 'el', label: 'Greek (el)' },
  { value: 'en', label: 'English (en)' },
];
const MESSAGE_CHANNELS = CHANNELS.filter((c) => !['in_person'].includes(c.key));
const VAR_HINT = {
  name: 'Business name',
  category: 'Category label',
  city: 'City',
  website: 'Website URL',
  instagram: 'Instagram handle',
  contact_person: 'Who we talk with',
  issues: 'Website problems found by the audit',
  greeting: 'Καλημέρα / Καλησπέρα by time of day',
  my_name: 'Your name (Settings → Profile)',
  my_business: 'Your business name',
  my_phone: 'Your phone',
  my_email: 'Your e-mail',
  portfolio_url: 'Your portfolio URL',
  portfolio_examples: 'Example sites',
};

const EMPTY = {
  name: '',
  channel: 'email',
  language: 'el',
  kind: 'first',
  audience: 'any',
  subject: '',
  body: '',
  use_ai: false,
  ai_instructions: '',
};
const FIELDS = Object.keys(EMPTY);
const pick = (t) => Object.fromEntries(FIELDS.map((k) => [k, t?.[k] ?? EMPTY[k]]));
const sameDraft = (a, b) => FIELDS.every((k) => String(a?.[k] ?? '') === String(b?.[k] ?? '') || (k === 'use_ai' && !!a?.[k] === !!b?.[k]));

const kindLabel = (k) => (k === 'followup' ? 'Follow-up' : 'First');
const audienceLabel = (a) => AUDIENCE_OPTIONS.find((o) => o.value === a)?.label || 'Any lead';

function TemplateListItem({ t, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150',
        active ? 'border-accent/40 bg-accent-soft' : 'border-transparent hover:border-border hover:bg-surface-2',
      )}
    >
      <span
        className={cn(
          'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
          active ? 'border-accent/30 bg-surface text-accent' : 'border-border bg-surface-2 text-fg-muted',
        )}
      >
        <ChannelIcon channel={t.channel} size={14} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13.5px] font-medium text-fg">{t.name || 'Untitled'}</span>
          {!!t.use_ai && <Sparkles size={12} className="shrink-0 text-violet-500" />}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1">
          <Badge size="sm" tone={t.kind === 'followup' ? 'info' : 'violet'}>
            {kindLabel(t.kind)}
          </Badge>
          {t.audience && t.audience !== 'any' && (
            <Badge size="sm" tone="neutral">
              {audienceLabel(t.audience)}
            </Badge>
          )}
          <span className="text-[11px] uppercase text-fg-subtle">{t.language || 'el'}</span>
        </span>
      </span>
    </button>
  );
}

function VariableChips({ onInsert }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TEMPLATE_VARIABLES.map((v) => (
        <button
          key={v}
          type="button"
          title={VAR_HINT[v]}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(v)}
          className="inline-flex h-6 items-center rounded-md border border-border bg-surface-2 px-1.5 font-mono text-[11.5px] text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-fg"
        >
          {`{{${v}}}`}
        </button>
      ))}
    </div>
  );
}

/** Body text with {{variables}} highlighted. */
function HighlightedText({ text }) {
  const parts = String(text || '').split(/(\{\{\s*\w+\s*\}\})/g);
  return parts.map((p, i) =>
    /^\{\{\s*\w+\s*\}\}$/.test(p) ? (
      <span key={i} className="rounded bg-accent-soft px-0.5 font-medium text-accent">
        {p}
      </span>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

function PreviewPanel({ template, dirty, onSaveFirst }) {
  const [lead, setLead] = useState(null);
  const [mode, setMode] = useState(null); // running mode
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const elapsed = useElapsed(!!mode);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [template?.id]);

  const run = async (m) => {
    if (!lead) return toast.error('Pick a lead to preview with');
    let id = template?.id;
    if (!id || dirty) {
      const saved = await onSaveFirst();
      if (!saved) return;
      id = saved.id;
    }
    setMode(m);
    setError(null);
    try {
      const r = await api.post('/pitch/generate', { lead_id: lead.id, channel: template.channel, template_id: id, mode: m });
      setResult({ ...r, mode: m });
    } catch (e) {
      setError(e);
    } finally {
      setMode(null);
    }
  };

  const isEmail = template?.channel === 'email';
  return (
    <Card className="flex flex-col">
      <CardHeader title="Preview" subtitle="Render this template for a real lead" icon={Eye} />
      <CardBody className="flex flex-1 flex-col gap-3">
        <LeadPicker value={lead} onChange={setLead} placeholder="Pick a sample lead…" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={Braces} loading={mode === 'template'} disabled={!!mode || !lead} onClick={() => run('template')}>
            {dirty || !template?.id ? 'Save & render' : 'Render template'}
          </Button>
          <Button size="sm" variant="primary" icon={Wand2} loading={mode === 'ai'} disabled={!!mode || !lead} onClick={() => run('ai')}>
            {dirty || !template?.id ? 'Save & preview with AI' : 'Preview with AI'}
          </Button>
        </div>
        {mode && (
          <div className="flex items-center gap-2 text-xs text-fg-subtle">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" />
            {mode === 'ai' ? 'Writing with AI' : 'Rendering'}… <span className="num">{elapsed.toFixed(1)}s</span>
          </div>
        )}
        {error && <div className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">{error.message}</div>}
        {result ? (
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface-2/50">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
              <Badge size="sm" tone={result.mode === 'ai' ? 'violet' : 'neutral'}>
                {result.mode === 'ai' ? <Sparkles size={11} /> : <Braces size={11} />}
                {result.mode === 'ai' ? 'AI' : 'Template'}
              </Badge>
              {result.provider && (
                <Badge size="sm" tone="neutral">
                  {result.provider}
                  {result.model ? ` · ${result.model}` : ''}
                </Badge>
              )}
              {result.ms != null && <span className="num text-[11px] text-fg-subtle">{(result.ms / 1000).toFixed(1)}s</span>}
              <Button
                size="xs"
                variant="ghost"
                icon={Copy}
                className="ml-auto"
                onClick={() => copyText([isEmail && result.subject ? `${result.subject}\n\n` : '', result.body || ''].join(''))}
              >
                Copy
              </Button>
            </div>
            {isEmail && result.subject && (
              <div className="border-b border-border px-3 py-2 text-[13px]">
                <span className="text-fg-subtle">Subject: </span>
                <span className="font-medium text-fg">{result.subject}</span>
              </div>
            )}
            <div className="max-h-[420px] flex-1 overflow-y-auto whitespace-pre-wrap px-3 py-3 text-[13px] leading-relaxed text-fg">{result.body}</div>
            <div className="border-t border-border px-3 py-1.5 text-[11px] text-fg-subtle">
              <span className="num">{(result.body || '').length}</span> chars · <span className="num">{wordCount(result.body)}</span> words
            </div>
          </div>
        ) : (
          !mode && (
            <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs leading-relaxed text-fg-subtle">
              {lead ? 'Render the template or let the AI personalise it for this lead.' : 'Pick a lead to see exactly what they would receive.'}
            </div>
          )
        )}
      </CardBody>
    </Card>
  );
}

export default function Templates() {
  const [sp, setSp] = useSearchParams();
  const confirm = useConfirm();
  const { data, error, loading, loaded, refetch, setData } = useApi('/templates', [], { initial: [] });
  const templates = useMemo(() => (Array.isArray(data) ? data : data?.items || []), [data]);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState(null); // number | 'new' | null
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const subjectRef = useRef(null);
  const bodyRef = useRef(null);
  const lastField = useRef('body');

  const original = useMemo(() => {
    if (selectedId === 'new') return EMPTY;
    return templates.find((t) => t.id === selectedId) || null;
  }, [selectedId, templates]);
  const dirty = !!draft && !!original && !sameDraft(draft, pick(original));

  const select = useCallback(
    async (id) => {
      if (id === selectedId) return;
      if (dirty) {
        const ok = await confirm({
          title: 'Discard unsaved changes?',
          body: 'You changed this template but did not save it.',
          confirmText: 'Discard',
          danger: true,
        });
        if (!ok) return;
      }
      setSelectedId(id);
      if (id === 'new') setDraft({ ...EMPTY, channel: filter !== 'all' ? filter : 'email' });
      else setDraft(pick(templates.find((t) => t.id === id)));
    },
    [selectedId, dirty, confirm, templates, filter],
  );

  // ?new=1 from the command palette
  useEffect(() => {
    if (sp.get('new')) {
      setSelectedId('new');
      setDraft({ ...EMPTY });
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev);
          n.delete('new');
          return n;
        },
        { replace: true },
      );
    }
  }, [sp, setSp]);

  // Auto-select the first template on load.
  useEffect(() => {
    if (selectedId == null && templates.length) {
      setSelectedId(templates[0].id);
      setDraft(pick(templates[0]));
    }
  }, [templates, selectedId]);

  const counts = useMemo(() => {
    const c = {};
    for (const t of templates) c[t.channel] = (c[t.channel] || 0) + 1;
    return c;
  }, [templates]);
  const filterTabs = [
    { key: 'all', label: 'All', count: templates.length },
    ...MESSAGE_CHANNELS.filter((c) => counts[c.key]).map((c) => ({ key: c.key, label: c.key === 'instagram' ? 'Instagram' : c.label, count: counts[c.key] })),
  ];
  const visible = templates.filter(
    (t) => (filter === 'all' || t.channel === filter) && (!q.trim() || `${t.name} ${t.subject} ${t.body}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const groups = useMemo(() => {
    const g = new Map();
    for (const t of visible) {
      if (!g.has(t.channel)) g.set(t.channel, []);
      g.get(t.channel).push(t);
    }
    return [...g.entries()].sort((a, b) => MESSAGE_CHANNELS.findIndex((c) => c.key === a[0]) - MESSAGE_CHANNELS.findIndex((c) => c.key === b[0]));
  }, [visible]);

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const insertVar = (v) => {
    const token = `{{${v}}}`;
    const field = lastField.current === 'subject' && draft.channel === 'email' ? 'subject' : 'body';
    const el = field === 'subject' ? subjectRef.current : bodyRef.current;
    const text = draft[field] || '';
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + token + text.slice(end);
    set(field, next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const save = async () => {
    if (!draft) return null;
    if (!draft.name.trim()) {
      toast.error('Give the template a name');
      return null;
    }
    if (!draft.body.trim()) {
      toast.error('The body is empty');
      return null;
    }
    setSaving(true);
    try {
      const body = { ...draft, subject: draft.channel === 'email' ? draft.subject : '', use_ai: !!draft.use_ai };
      let t;
      if (selectedId === 'new' || selectedId == null) {
        const r = await api.post('/templates', body);
        t = r?.template || r;
        setData((list) => [...(Array.isArray(list) ? list : []), t]);
      } else {
        const r = await api.patch(`/templates/${selectedId}`, body);
        t = r?.template || { ...original, ...body };
        setData((list) => (Array.isArray(list) ? list.map((x) => (x.id === selectedId ? t : x)) : list));
      }
      setSelectedId(t.id);
      setDraft(pick(t));
      toast.success('Template saved');
      return t;
    } catch (e) {
      toast.error(e.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const duplicate = async () => {
    if (!draft) return;
    try {
      const r = await api.post('/templates', { ...draft, name: `${draft.name || 'Template'} (copy)` });
      const t = r?.template || r;
      setData((list) => [...(Array.isArray(list) ? list : []), t]);
      setSelectedId(t.id);
      setDraft(pick(t));
      toast.success('Template duplicated');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const remove = async () => {
    if (selectedId === 'new') {
      setSelectedId(null);
      setDraft(null);
      return;
    }
    const ok = await confirm({
      title: `Delete “${original?.name || 'template'}”?`,
      body: 'Messages already created from it are kept. This cannot be undone.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.del(`/templates/${selectedId}`);
      setData((list) => (Array.isArray(list) ? list.filter((x) => x.id !== selectedId) : list));
      setSelectedId(null);
      setDraft(null);
      toast.success('Template deleted');
    } catch (e) {
      toast.error(e.message);
    }
  };

  // Ctrl+S saves
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && draft) {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const isEmail = draft?.channel === 'email';
  const previewTemplate = draft ? { ...draft, id: selectedId === 'new' ? null : selectedId } : null;

  return (
    <div>
      <PageHeader
        icon={FileText}
        title="Templates"
        description="Reusable first messages and follow-ups. Variables are filled per lead; AI can personalise them."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => select('new')}>
            New template
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* List */}
        <Card className="flex flex-col self-start lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)]">
          <div className="space-y-3 border-b border-border p-3">
            <Input icon={Search} size="sm" placeholder="Filter templates…" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="flex flex-wrap gap-1">
              {filterTabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11.5px] font-medium transition-colors',
                    filter === t.key ? 'border-accent/40 bg-accent-soft text-fg' : 'border-border bg-surface-2 text-fg-muted hover:text-fg',
                  )}
                >
                  {t.key !== 'all' && <ChannelIcon channel={t.key} size={11} />}
                  {t.label}
                  <span className="num text-fg-subtle">{t.count}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {!loaded && loading ? (
              <div className="space-y-2 p-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 rounded-lg" />
                ))}
              </div>
            ) : error && !templates.length ? (
              <ErrorState error={error} onRetry={refetch} />
            ) : templates.length === 0 ? (
              <EmptyState
                compact
                icon={FileText}
                title="No templates yet"
                description="Create your first pitch template."
                action={
                  <Button size="sm" variant="primary" icon={Plus} onClick={() => select('new')}>
                    New template
                  </Button>
                }
              />
            ) : visible.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-fg-subtle">No templates match.</div>
            ) : (
              <div className="space-y-3">
                {selectedId === 'new' && (
                  <TemplateListItem t={{ ...draft, name: draft?.name || 'New template' }} active onClick={() => {}} />
                )}
                {groups.map(([ch, list]) => (
                  <div key={ch}>
                    <div className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{channelLabel(ch)}</div>
                    <div className="space-y-0.5">
                      {list.map((t) => (
                        <TemplateListItem key={t.id} t={t} active={t.id === selectedId} onClick={() => select(t.id)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Editor + preview */}
        {!draft ? (
          <Card>
            <EmptyState
              icon={FileText}
              title="Pick a template to edit"
              description="Or start a new one. Use variables like {{name}} and {{issues}} so every message feels personal."
              action={
                <Button variant="primary" icon={Plus} onClick={() => select('new')}>
                  New template
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid min-w-0 gap-5 2xl:grid-cols-[minmax(0,1fr)_400px]">
            <Card className="min-w-0">
              <CardHeader
                title={selectedId === 'new' ? 'New template' : draft.name || 'Untitled'}
                subtitle={
                  selectedId !== 'new' && original?.updated_at ? `Last saved ${fmtDateShort(original.updated_at)}` : 'Not saved yet'
                }
                icon={FileText}
                actions={
                  <>
                    {dirty && <Badge tone="warning" size="sm">Unsaved</Badge>}
                    {selectedId !== 'new' && (
                      <Button size="sm" variant="ghost" icon={Copy} onClick={duplicate}>
                        Duplicate
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" onClick={remove} aria-label="Delete template">
                      <Trash2 size={15} />
                    </Button>
                  </>
                }
              />
              <CardBody className="space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Name" className="md:col-span-2">
                    <Input value={draft.name} placeholder="e.g. No website · bakery · first e-mail" onChange={(e) => set('name', e.target.value)} />
                  </Field>
                  <Field label="Channel">
                    <Select value={draft.channel} onChange={(e) => set('channel', e.target.value)} options={MESSAGE_CHANNELS.map((c) => ({ value: c.key, label: c.label }))} />
                  </Field>
                  <Field label="Language">
                    <Select value={draft.language} onChange={(e) => set('language', e.target.value)} options={LANG_OPTIONS} />
                  </Field>
                  <Field label="Kind" hint="Follow-ups are sent automatically after the first e-mail if there is no reply.">
                    <Tabs
                      variant="segment"
                      tabs={KIND_OPTIONS.map((o) => ({ key: o.value, label: o.label }))}
                      value={draft.kind}
                      onChange={(v) => set('kind', v)}
                    />
                  </Field>
                  <Field label="Audience" hint="Which leads this template fits best.">
                    <Select value={draft.audience} onChange={(e) => set('audience', e.target.value)} options={AUDIENCE_OPTIONS} />
                  </Field>
                </div>

                {isEmail && (
                  <Field label="Subject">
                    <Input
                      ref={subjectRef}
                      value={draft.subject}
                      placeholder="{{name}}: μια ιδέα για την παρουσία σας online"
                      onFocus={() => (lastField.current = 'subject')}
                      onChange={(e) => set('subject', e.target.value)}
                    />
                  </Field>
                )}

                <Field
                  label="Body"
                  right={
                    <span className="num text-[11.5px] text-fg-subtle">
                      {draft.body.length} chars · {wordCount(draft.body)} words
                    </span>
                  }
                >
                  <Textarea
                    ref={bodyRef}
                    value={draft.body}
                    rows={14}
                    className="min-h-[280px] font-[inherit] text-[13.5px]"
                    placeholder={'{{greeting}},\n\nείδα το {{name}} στο Instagram…'}
                    onFocus={() => (lastField.current = 'body')}
                    onChange={(e) => set('body', e.target.value)}
                  />
                </Field>

                <div>
                  <div className="mb-2 flex items-center gap-2 text-[12.5px] font-medium text-fg-muted">
                    <Braces size={13} /> Insert a variable {isEmail ? '(into the subject or body, where the cursor was)' : 'at the cursor'}
                  </div>
                  <VariableChips onInsert={insertVar} />
                </div>

                <div className="rounded-xl border border-border bg-surface-2/50 p-4">
                  <Switch
                    checked={!!draft.use_ai}
                    onChange={(v) => set('use_ai', v)}
                    label={
                      <span className="flex items-center gap-1.5">
                        <Sparkles size={14} className="text-violet-500" /> Use AI to personalise
                      </span>
                    }
                    description="The AI rewrites this template for each lead (their category, city, website problems), keeping your structure and tone."
                  />
                  {!!draft.use_ai && (
                    <Field label="AI instructions" className="mt-4" hint="Optional. E.g. «Κράτα το κάτω από 90 λέξεις, φιλικό ύφος, χωρίς τιμές.»">
                      <Textarea value={draft.ai_instructions || ''} rows={3} onChange={(e) => set('ai_instructions', e.target.value)} />
                    </Field>
                  )}
                </div>

                {draft.body && (
                  <details className="group rounded-xl border border-border">
                    <summary className="cursor-pointer select-none px-4 py-2.5 text-[12.5px] font-medium text-fg-muted hover:text-fg">Show variables highlighted</summary>
                    <div className="whitespace-pre-wrap border-t border-border px-4 py-3 text-[13px] leading-relaxed text-fg">
                      {isEmail && draft.subject && (
                        <div className="mb-3 font-medium">
                          <HighlightedText text={draft.subject} />
                        </div>
                      )}
                      <HighlightedText text={draft.body} />
                    </div>
                  </details>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                  {dirty && selectedId !== 'new' && (
                    <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft(pick(original))}>
                      Discard
                    </Button>
                  )}
                  <Button variant="primary" icon={Save} loading={saving} disabled={!dirty && selectedId !== 'new'} onClick={save}>
                    {selectedId === 'new' ? 'Create template' : 'Save changes'}
                  </Button>
                </div>
              </CardBody>
            </Card>

            <div className="min-w-0 2xl:sticky 2xl:top-20 2xl:self-start">
              <PreviewPanel template={previewTemplate} dirty={dirty || selectedId === 'new'} onSaveFirst={save} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
