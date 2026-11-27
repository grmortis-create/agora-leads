import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Wand2, Sparkles, FileText } from 'lucide-react';
import { CHANNELS } from '@shared/constants.js';
import { api } from '@/lib/api.js';
import { useApi } from '@/lib/hooks.js';
import { useJob } from '@/lib/status.jsx';
import { pluralize } from '@/lib/format.js';
import { Dialog, Field, Select, Switch, Textarea, Button, Tabs } from '@/components/ui/index.js';
import { JobCard } from '@/components/JobLog.jsx';
import { useProviderOptions } from '@/components/finder/useProviders.js';

const PITCH_CHANNELS = CHANNELS.filter((c) => ['email', 'instagram', 'facebook', 'tiktok', 'whatsapp', 'viber'].includes(c.key));

export function PitchDialog({ open, onClose, ids, onStarted }) {
  const [channel, setChannel] = useState('email');
  const [templateId, setTemplateId] = useState('');
  const [provider, setProvider] = useState('');
  const [mode, setMode] = useState('ai');
  const [queue, setQueue] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [jobId, setJobId] = useState(null);
  const templates = useApi(open ? '/templates' : null, [], { initial: [] });
  const { options: providerOptions } = useProviderOptions();
  const { job, running } = useJob(jobId);

  useEffect(() => {
    if (open) setJobId(null);
  }, [open]);

  const tplOptions = useMemo(() => {
    const list = Array.isArray(templates.data) ? templates.data : templates.data?.items || [];
    return list
      .filter((t) => !t.channel || t.channel === 'any' || t.channel === channel)
      .map((t) => ({ value: String(t.id), label: `${t.name}${t.kind === 'followup' ? ' · follow-up' : ''}${t.language ? ` · ${String(t.language).toUpperCase()}` : ''}` }));
  }, [templates.data, channel]);

  useEffect(() => {
    if (templateId && !tplOptions.some((o) => o.value === templateId)) setTemplateId('');
  }, [tplOptions, templateId]);

  const start = async () => {
    setBusy(true);
    try {
      const body = { lead_ids: ids, channel, mode, queue };
      if (templateId) body.template_id = Number(templateId);
      if (provider && mode === 'ai') body.provider = provider;
      if (instructions.trim() && mode === 'ai') body.instructions = instructions.trim();
      const r = await api.post('/pitch/bulk', body);
      if (!r?.job_id) throw new Error('The server did not return a job id');
      setJobId(r.job_id);
      onStarted?.(r.job_id);
      toast(`Writing ${pluralize(ids.length, 'pitch', 'pitches')}…`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const isEmail = channel === 'email';
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={Wand2}
      size="lg"
      title={`Write pitches for ${pluralize(ids.length, 'lead')}`}
      description="One personalised message per lead. They land in the Outbox as drafts (or queued) so you can review them first. Do-not-contact leads and leads without an address for the channel are skipped."
      footer={
        jobId ? (
          <Button variant="primary" onClick={onClose}>
            {running ? 'Close · keeps running' : 'Done'}
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" icon={mode === 'ai' ? Sparkles : FileText} loading={busy} onClick={start} disabled={!ids.length || (mode === 'template' && !templateId)}>
              {mode === 'ai' ? 'Generate with AI' : 'Fill template'}
            </Button>
          </>
        )
      }
    >
      {jobId ? (
        <JobCard job={job || { title: 'Writing pitches', status: 'queued', log: [] }} />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Channel">
              <Select value={channel} onChange={(e) => setChannel(e.target.value)} options={PITCH_CHANNELS.map((c) => ({ value: c.key, label: c.label }))} />
            </Field>
            <Field label="Mode">
              <Tabs
                variant="segment"
                value={mode}
                onChange={setMode}
                tabs={[
                  { key: 'ai', label: 'AI personalised', icon: Sparkles },
                  { key: 'template', label: 'Template only', icon: FileText },
                ]}
              />
            </Field>
            <Field label="Template" hint={mode === 'ai' ? 'Optional: the AI uses it as a base.' : 'Required in template mode.'}>
              <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)} placeholder={mode === 'ai' ? 'No template (AI writes freely)' : 'Choose a template'} options={tplOptions} />
            </Field>
            <Field label="AI provider">
              <Select value={provider} onChange={(e) => setProvider(e.target.value)} options={providerOptions} disabled={mode !== 'ai'} />
            </Field>
          </div>
          {mode === 'ai' && (
            <Field label="Extra instruction" hint="Optional, applies to every message.">
              <Textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Mention the Christmas season, keep it under 80 words…" />
            </Field>
          )}
          <div className="rounded-xl border border-border bg-surface-2/50 p-3.5">
            <Switch
              checked={queue}
              onChange={setQueue}
              label="Queue for sending"
              description={
                isEmail
                  ? 'Queued e-mails are sent by auto-send inside the sending window (when it is ON). Off = drafts you approve in the Outbox.'
                  : 'DMs are never sent automatically. Queued DMs wait in the Outbox for you to copy and send by hand.'
              }
            />
          </div>
        </div>
      )}
    </Dialog>
  );
}

export default PitchDialog;
