import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Presentation, Printer, Copy, Download, PencilLine, RotateCcw, Save, AlertTriangle, UserRound, X } from 'lucide-react';
import { DEFAULT_BRIEF } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { useApi } from '@/lib/hooks.js';
import { copyText } from '@/lib/links.js';
import { Button, Card, Field, Input, Textarea, Switch, PageHeader, Skeleton } from '@/components/ui/index.js';
import { LeadPicker } from '@/components/templates/LeadPicker.jsx';
import { normalizePricing } from '@/components/quotes/quote.js';
import { BriefDocument, BRIEF_CSS, briefText, briefHtml, mergeBrief } from '@/components/brief/BriefDocument.jsx';

// "Title | text" lines <-> [{ title, text }]
const toLines = (list, a, b) => (list || []).map((x) => `${x[a]} | ${x[b]}`).join('\n');
const fromLines = (text, a, b) =>
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf('|');
      return i === -1 ? { [a]: l, [b]: '' } : { [a]: l.slice(0, i).trim(), [b]: l.slice(i + 1).trim() };
    });

// "Name | link | image | label | text" lines <-> [{ name, url, image, tag, text }]
const worksToLines = (list) => (list || []).map((p) => [p.name, p.url, p.image, p.tag, p.text].map((x) => x || '').join(' | ')).join('\n');
const worksFromLines = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [name = '', url = '', image = '', tag = '', ...rest] = l.split('|').map((s) => s.trim());
      return { name, url, image, tag, text: rest.join(' | ') };
    });

function toForm(b) {
  return {
    title: b.title,
    subtitle: b.subtitle,
    intro: b.intro,
    closing: b.closing,
    services: toLines(b.services, 'title', 'text'),
    why: (b.why || []).join('\n'),
    steps: toLines(b.steps, 'title', 'text'),
    faq: toLines(b.faq, 'q', 'a'),
    portfolio: worksToLines(b.portfolio),
  };
}

function fromForm(f, base) {
  return {
    ...base,
    title: f.title,
    subtitle: f.subtitle,
    intro: f.intro,
    closing: f.closing,
    services: fromLines(f.services, 'title', 'text'),
    why: f.why.split('\n').map((s) => s.trim()).filter(Boolean),
    steps: fromLines(f.steps, 'title', 'text'),
    faq: fromLines(f.faq, 'q', 'a'),
    portfolio: worksFromLines(f.portfolio),
  };
}

export default function Brief() {
  const [sp, setSp] = useSearchParams();
  const settingsReq = useApi('/settings');
  const profile = settingsReq.data?.profile || {};
  const pricing = useMemo(() => normalizePricing(settingsReq.data?.pricing), [settingsReq.data]);
  const [brief, setBrief] = useState(null); // working copy
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lead, setLead] = useState(null);
  const docRef = useRef(null);

  useEffect(() => {
    if (settingsReq.data && !brief) setBrief(mergeBrief(settingsReq.data.brief));
  }, [settingsReq.data, brief]);

  // ?for=<lead id> personalises the brief (?lead= belongs to the lead drawer).
  const forId = sp.get('for');
  useEffect(() => {
    if (!forId || lead?.id === Number(forId)) return;
    api.get(`/leads/${forId}`).then((r) => setLead(r?.lead || null)).catch((e) => toast.error(e.message));
  }, [forId]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseLead = (l) => {
    setLead(l);
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      if (l) n.set('for', String(l.id));
      else n.delete('for');
      return n;
    }, { replace: true });
  };

  const save = async (next) => {
    setSaving(true);
    try {
      await api.put('/settings', { brief: next });
      setBrief(next);
      toast.success('Brief saved');
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const fileTitle = lead ? `Πρόταση για ${lead.name}` : brief?.title || 'Brief';

  // Print the standalone HTML in a hidden frame, so the app layout never cuts the pages.
  const print = async () => {
    if (!docRef.current) return;
    const html = await briefHtml(docRef.current, fileTitle);
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();
    await new Promise((r) => setTimeout(r, 400));
    const prev = document.title;
    document.title = fileTitle; // the browser uses it as the PDF file name
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => {
      document.title = prev;
      frame.remove();
    }, 1000);
  };

  const download = async () => {
    if (!docRef.current) return;
    const html = await briefHtml(docRef.current, fileTitle);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    a.download = `${fileTitle.replace(/[\\/:*?"<>|]+/g, '').trim() || 'brief'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const missingProfile = settingsReq.data && !profile.my_name && !profile.my_business;

  return (
    <div>
      <style>{BRIEF_CSS}</style>
      <PageHeader
        icon={Presentation}
        title="Brief"
        description="A Greek presentation of your services for customers. Print it to PDF, copy it as text, or download it as a file."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button icon={Copy} onClick={() => brief && copyText(briefText({ brief, profile, pricing, lead }), 'Brief text copied')} disabled={!brief}>
              Copy text
            </Button>
            <Button icon={Download} onClick={download} disabled={!brief}>
              Download HTML
            </Button>
            <Button variant="primary" icon={Printer} onClick={print} disabled={!brief}>
              Print / Save PDF
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          {missingProfile && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[13px] text-amber-700 dark:text-amber-300">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>
                Your name, phone and e-mail are empty, so the brief has no contact details.{' '}
                <Link to="/settings?section=profile" className="font-medium underline underline-offset-2">
                  Fill in your profile
                </Link>
                .
              </span>
            </div>
          )}

          <Card className="space-y-4 p-4">
            <Field label="For a lead (optional)" hint="Adds their name, what you noticed about their website, and the package that fits them.">
              <LeadPicker value={lead} onChange={chooseLead} placeholder="Search a lead…" />
            </Field>
            {lead && (
              <div className="flex items-center gap-2 text-xs text-fg-muted">
                <UserRound size={13} />
                <span className="truncate">{lead.name}</span>
                <button type="button" onClick={() => chooseLead(null)} className="ml-auto inline-flex items-center gap-1 text-fg-subtle hover:text-fg">
                  <X size={12} /> General brief
                </button>
              </div>
            )}
            {brief && (
              <Switch
                checked={!!brief.show_prices}
                onChange={(v) => setBrief((b) => ({ ...b, show_prices: v }))}
                label="Show prices"
                description="Packages with “from” prices (Settings → Pricing)."
              />
            )}
          </Card>

          <Card className="p-4">
            {!editing ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  icon={PencilLine}
                  onClick={() => {
                    setForm(toForm(brief));
                    setEditing(true);
                  }}
                  disabled={!brief}
                >
                  Edit texts
                </Button>
                <Button variant="ghost" icon={Save} loading={saving} onClick={() => save(brief)} disabled={!brief}>
                  Save
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <Field label="Title">
                  <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </Field>
                <Field label="Subtitle">
                  <Input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
                </Field>
                <Field label="Introduction">
                  <Textarea rows={4} value={form.intro} onChange={(e) => setForm({ ...form, intro: e.target.value })} />
                </Field>
                <Field label="Services" hint="One per line: title | text">
                  <Textarea rows={5} value={form.services} onChange={(e) => setForm({ ...form, services: e.target.value })} />
                </Field>
                <Field label="Why work with you" hint="One point per line">
                  <Textarea rows={5} value={form.why} onChange={(e) => setForm({ ...form, why: e.target.value })} />
                </Field>
                <Field label="Steps" hint="One per line: title | text">
                  <Textarea rows={4} value={form.steps} onChange={(e) => setForm({ ...form, steps: e.target.value })} />
                </Field>
                <Field label="Portfolio" hint="One site per line: name | link | image | label | text. Use the label «Δείγμα» for a site that is not a paid job.">
                  <Textarea rows={7} value={form.portfolio} onChange={(e) => setForm({ ...form, portfolio: e.target.value })} />
                </Field>
                <Field label="Questions" hint="One per line: question | answer">
                  <Textarea rows={5} value={form.faq} onChange={(e) => setForm({ ...form, faq: e.target.value })} />
                </Field>
                <Field label="Closing (call to action)">
                  <Textarea rows={3} value={form.closing} onChange={(e) => setForm({ ...form, closing: e.target.value })} />
                </Field>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="primary"
                    icon={Save}
                    loading={saving}
                    onClick={async () => {
                      if (await save(fromForm(form, brief))) setEditing(false);
                    }}
                  >
                    Save texts
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    icon={RotateCcw}
                    className="ml-auto"
                    onClick={() => setForm(toForm({ ...DEFAULT_BRIEF, show_prices: brief.show_prices }))}
                    title="Put the default Greek texts back in the form"
                  >
                    Default texts
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>

        <div id="brief-print" className="min-w-0 overflow-x-auto rounded-xl bg-[#d9d7e2] py-7 dark:bg-[#1b1d26]">
          {brief ? (
            <BriefDocument brief={editing && form ? fromForm(form, brief) : brief} profile={profile} pricing={pricing} lead={lead} docRef={docRef} />
          ) : (
            <div className="mx-auto w-[794px] space-y-4 rounded-md bg-white/80 p-14">
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-40 w-full" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
