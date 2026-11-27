import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SEGMENT_OF } from '@shared/constants.js';
import { Link } from 'react-router-dom';
import {
  PenLine,
  Sparkles,
  FileText,
  Send,
  Clock,
  Save,
  Copy,
  ExternalLink,
  Phone,
  PhoneCall,
  CheckCircle2,
  Ban,
  Wand2,
  Bot,
  Presentation,
} from 'lucide-react';
import { api } from '@/lib/api.js';
import { useApi, useElapsed } from '@/lib/hooks.js';
import { useOutbox } from '@/lib/status.jsx';
import { channelLabel, wordCount } from '@/lib/format.js';
import { leadChannels, channelAddress, dmOpenUrl, copyText, telLink, DM_APP_LABEL } from '@/lib/links.js';
import { cn } from '@/lib/cn.js';
import { inputBase } from '@/components/ui/Input.jsx';
import { Button, Select, ChannelIcon, EmptyState, useConfirm, Badge, Tabs } from '@/components/ui/index.js';
import { Section } from './Section.jsx';

const DM_CHANNELS = ['instagram', 'facebook', 'tiktok', 'whatsapp', 'viber'];
const DM_LIMIT = { instagram: 1000, tiktok: 1000, facebook: 2000 };
const CALL_OUTCOMES = [
  { key: 'no_answer', label: 'No answer' },
  { key: 'talked', label: 'Talked' },
  { key: 'call_back', label: 'Call back' },
];

/** Templates whose channel fits the composer channel. */
function templateFits(t, channel) {
  const c = String(t.channel || '').toLowerCase();
  if (!c || c === 'any' || c === 'all') return true;
  if (c === channel) return true;
  if (c === 'dm' && DM_CHANNELS.includes(channel)) return true;
  if (c === 'whatsapp' && channel === 'viber') return true; // one template for both chat apps
  return false;
}

// Best template for this lead: first message vs follow-up, then "no website" vs "old website" audience.
function bestTemplate(list, lead) {
  const old = ['outdated', 'weak', 'good'].includes(lead.website_status);
  const kind = lead.last_contact_at ? 'followup' : 'first';
  const seg = SEGMENT_OF[lead.category];
  const rank = (t) =>
    (String(t.audience || '').startsWith('seg:') ? (t.audience === `seg:${seg}` ? 6 : -20) : 0) +
    (t.kind === kind ? 4 : t.kind === 'first' ? 1 : 0) +
    (t.audience === (old ? 'old_website' : 'no_website') ? 2 : t.audience === 'any' || !t.audience ? 1 : 0);
  return [...list].sort((a, b) => rank(b) - rank(a) || a.id - b.id)[0] || null;
}

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
};

export function Composer({ lead, onChanged, onPatch, onAddActivity }) {
  const channels = useMemo(() => leadChannels(lead), [lead]);
  const [channel, setChannel] = useState(channels[0] || null);
  const [templateId, setTemplateId] = useState('');
  const [provider, setProvider] = useState('');
  const [instructions, setInstructions] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [meta, setMeta] = useState(null); // { provider, model, ms, mode }
  const [generating, setGenerating] = useState(null); // 'ai' | 'template' | null
  const [busy, setBusy] = useState(null); // 'send' | 'queue' | 'draft' | 'dm' | 'call'
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [outcome, setOutcome] = useState('talked');
  const [callNote, setCallNote] = useState('');
  const elapsed = useElapsed(!!generating);
  const confirm = useConfirm();
  const outbox = useOutbox();

  const templates = useApi('/templates', []);
  const providers = useApi('/ai/providers', []);

  // Keep the channel valid when the lead's contacts change.
  useEffect(() => {
    if (!channel || !channels.includes(channel)) setChannel(channels[0] || null);
  }, [channels, channel]);
  useEffect(() => {
    setAwaitingConfirm(false);
  }, [channel]);

  const tplList = Array.isArray(templates.data) ? templates.data : templates.data?.items || [];
  const fitting = tplList.filter((t) => channel && templateFits(t, channel));
  // Pick the best fitting template automatically until the user chooses one by hand.
  const pickedByHand = useRef(false);
  const fittingKey = fitting.map((t) => t.id).join(',');
  useEffect(() => {
    if (pickedByHand.current && fitting.some((t) => String(t.id) === String(templateId))) return;
    pickedByHand.current = false;
    const best = bestTemplate(fitting, lead);
    setTemplateId(best ? String(best.id) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, fittingKey, lead.website_status, lead.last_contact_at]);

  const providerList = Array.isArray(providers.data) ? providers.data : [];
  const providerOptions = [
    { value: '', label: 'Auto (default provider)' },
    ...providerList
      .filter((p) => p.enabled !== false)
      .map((p) => ({
        value: p.key,
        label: `${p.label || p.key}${p.model ? ` · ${p.model}` : ''}${p.available === false ? ' (not available)' : p.ready === false ? ' (needs login)' : ''}`,
      })),
  ];

  if (lead.do_not_contact) {
    return (
      <Section title="Compose" icon={PenLine}>
        <EmptyState compact icon={Ban} title="Do not contact" description="This lead asked not to be contacted. Turn off “Do not contact” in the header to write to them again." />
      </Section>
    );
  }
  if (!channels.length) {
    return (
      <Section title="Compose" icon={PenLine}>
        <EmptyState
          compact
          icon={PenLine}
          title="No contact channel yet"
          description="Add an e-mail, phone or social handle in the contact card, or use “Find contacts”."
        />
      </Section>
    );
  }

  const isEmail = channel === 'email';
  const isPhone = channel === 'phone';
  const isDM = DM_CHANNELS.includes(channel);
  const limit = DM_LIMIT[channel];
  const tooLong = limit && body.length > limit;

  const generate = async (mode) => {
    if (mode === 'template' && !templateId) {
      toast.error('Pick a template first');
      return;
    }
    setGenerating(mode);
    try {
      const r = await api.post('/pitch/generate', {
        lead_id: lead.id,
        channel,
        template_id: templateId ? Number(templateId) : undefined,
        provider: mode === 'ai' && provider ? provider : undefined,
        instructions: mode === 'ai' && instructions.trim() ? instructions.trim() : undefined,
        language: lead.language || undefined,
        mode,
      });
      if (r?.subject != null && isEmail) setSubject(r.subject);
      setBody(r?.body || '');
      setMeta({ provider: r?.provider, model: r?.model, ms: r?.ms, mode });
      setAwaitingConfirm(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setGenerating(null);
    }
  };

  const createMessage = async (status) => {
    const r = await api.post('/messages', {
      lead_id: lead.id,
      channel,
      to_addr: channelAddress(lead, channel) || undefined,
      subject: isEmail ? subject : undefined,
      body,
      status,
      template_id: templateId ? Number(templateId) : undefined,
      provider: meta?.provider || undefined,
    });
    return r?.message;
  };

  const reset = () => {
    setSubject('');
    setBody('');
    setMeta(null);
    setAwaitingConfirm(false);
  };

  const guard = () => {
    if (!body.trim()) {
      toast.error('Write or generate a message first');
      return false;
    }
    if (isEmail && !subject.trim()) {
      toast.error('Add a subject');
      return false;
    }
    return true;
  };

  const sendNow = async () => {
    if (!guard()) return;
    const ok = await confirm({
      title: 'Send this e-mail now?',
      icon: Send,
      confirmText: 'Send now',
      body: (
        <span>
          It goes out immediately to <b className="text-fg">{lead.email}</b> through your SMTP account, even if auto-send is off.
        </span>
      ),
    });
    if (!ok) return;
    setBusy('send');
    try {
      const m = await createMessage('draft');
      await api.post(`/messages/${m.id}/send`);
      toast.success(`E-mail sent to ${lead.email}`);
      reset();
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
      onChanged?.();
    } finally {
      setBusy(null);
    }
  };

  const saveAs = async (status) => {
    if (!guard()) return;
    setBusy(status === 'queued' ? 'queue' : 'draft');
    try {
      await createMessage(status);
      if (status === 'queued') {
        toast.success(outbox?.status?.auto_send ? 'Added to the outbox · auto-send will deliver it inside the sending window' : 'Added to the outbox · auto-send is off, send it from the Outbox');
      } else toast.success('Draft saved to the outbox');
      reset();
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const copyAndOpen = async () => {
    if (!body.trim()) {
      toast.error('Write or generate a message first');
      return;
    }
    await copyText(body, `Copied · paste it in ${DM_APP_LABEL[channel] || channelLabel(channel)}`);
    const url = dmOpenUrl(channel, lead, body);
    if (url) window.open(url, url.startsWith('http') ? '_blank' : '_self', 'noreferrer');
    setAwaitingConfirm(true);
  };

  const markSentByHand = async () => {
    setBusy('dm');
    try {
      const m = await createMessage('draft');
      await api.post(`/messages/${m.id}/send`);
      toast.success(`Logged as sent on ${DM_APP_LABEL[channel] || channelLabel(channel)}`);
      reset();
      onChanged?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const logCall = async () => {
    setBusy('call');
    try {
      const label = CALL_OUTCOMES.find((o) => o.key === outcome)?.label || outcome;
      await onAddActivity({
        type: 'call',
        channel: 'phone',
        direction: 'out',
        subject: `Call · ${label}`,
        body: callNote.trim() || undefined,
      });
      if (outcome === 'call_back' && !lead.next_action_at) await onPatch({ next_action_at: tomorrow() }).catch(() => {});
      toast.success(outcome === 'call_back' ? 'Call logged · follow-up set for tomorrow' : 'Call logged');
      setCallNote('');
    } catch {
      /* toasted by caller */
    } finally {
      setBusy(null);
    }
  };

  const tabs = channels.map((c) => ({
    key: c,
    label: (
      <span className="flex items-center gap-1.5">
        <ChannelIcon channel={c} size={13} />
        {c === 'facebook' ? 'Messenger' : c === 'instagram' ? 'Instagram' : channelLabel(c)}
      </span>
    ),
  }));

  return (
    <Section title="Compose" icon={PenLine} subtitle={channelAddress(lead, channel) || null}>
      <div className="space-y-3">
        <Tabs variant="pill" tabs={tabs} value={channel} onChange={setChannel} />

        <div className="grid grid-cols-2 gap-2">
          <Select
            size="sm"
            value={templateId}
            onChange={(e) => {
              pickedByHand.current = true;
              setTemplateId(e.target.value);
            }}
            options={[
              { value: '', label: fitting.length ? 'No template (free AI pitch)' : templates.error ? 'Templates unavailable' : 'No templates for this channel' },
              ...fitting.map((t) => ({ value: String(t.id), label: `${t.name}${t.kind === 'followup' ? ' · follow-up' : ''}` })),
            ]}
          />
          <Select size="sm" value={provider} onChange={(e) => setProvider(e.target.value)} options={providerOptions} />
        </div>
        <input
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Extra instruction for the AI (optional), e.g. mention their Christmas cakes, keep it very short"
          className={cn(inputBase, 'h-8 px-2.5 text-[13px]')}
          onKeyDown={(e) => e.key === 'Enter' && !generating && generate('ai')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" icon={Sparkles} loading={generating === 'ai'} disabled={!!generating} onClick={() => generate('ai')}>
            {generating === 'ai' ? `Generating… ${elapsed.toFixed(1)}s` : 'Generate with AI'}
          </Button>
          <Button size="sm" icon={FileText} loading={generating === 'template'} disabled={!!generating || !templateId} onClick={() => generate('template')}>
            Use template
          </Button>
          {meta && !generating && (
            <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-fg-subtle">
              {meta.mode === 'ai' ? <Bot size={12} /> : <Wand2 size={12} />}
              {meta.mode === 'ai' ? [meta.provider, meta.model].filter(Boolean).join(' · ') || 'AI' : 'Template'}
              {meta.ms != null && <span className="num">· {(meta.ms / 1000).toFixed(1)}s</span>}
            </span>
          )}
        </div>

        <div className={cn('space-y-2 transition-opacity', generating && 'pointer-events-none opacity-50')}>
          {isEmail && (
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className={cn(inputBase, 'h-9 px-3 text-[13.5px] font-medium')}
            />
          )}
          <div className="relative">
            <textarea
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setAwaitingConfirm(false);
              }}
              rows={isPhone ? 7 : 9}
              placeholder={isPhone ? 'Call script: generate one with AI or write your talking points…' : 'Write your message, or generate one with AI…'}
              className={cn(inputBase, 'min-h-40 resize-y px-3 py-2.5 pb-7 text-[13.5px] leading-relaxed')}
            />
            <div className="pointer-events-none absolute bottom-2 right-3 flex items-center gap-2 text-[11px] text-fg-subtle">
              <span className={cn('num', tooLong && 'font-medium text-red-500')}>
                {body.length}
                {limit ? `/${limit}` : ''} chars
              </span>
              <span>·</span>
              <span className="num">{wordCount(body)} words</span>
            </div>
          </div>
          {tooLong && <div className="text-xs text-red-500">{DM_APP_LABEL[channel]} messages over {limit} characters may be cut. Shorten it.</div>}
        </div>

        {isEmail && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button size="sm" variant="primary" icon={Send} loading={busy === 'send'} disabled={!!busy || !!generating} onClick={sendNow}>
              Send now
            </Button>
            <Button size="sm" icon={Clock} loading={busy === 'queue'} disabled={!!busy || !!generating} onClick={() => saveAs('queued')}>
              Add to outbox
            </Button>
            <Button size="sm" variant="ghost" icon={Save} loading={busy === 'draft'} disabled={!!busy || !!generating} onClick={() => saveAs('draft')}>
              Save draft
            </Button>
            <Button size="sm" variant="ghost" icon={Presentation} as={Link} to={`/brief?for=${lead.id}`} title="A Greek presentation for this lead: print it to PDF and attach it">
              Brief
            </Button>
            <span className="ml-auto text-[11.5px] text-fg-subtle">
              Auto-send {outbox?.status?.auto_send ? <Badge tone="success" size="sm">ON</Badge> : <Badge size="sm">OFF</Badge>}
            </span>
          </div>
        )}

        {isDM && (
          <div className="space-y-2 pt-1">
            {!awaitingConfirm ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="primary" icon={Copy} iconRight={ExternalLink} disabled={!!busy || !!generating} onClick={copyAndOpen}>
                  Copy & open {DM_APP_LABEL[channel]}
                </Button>
                <Button size="sm" variant="ghost" icon={Save} loading={busy === 'draft'} disabled={!!busy || !!generating} onClick={() => saveAs('draft')}>
                  Save draft
                </Button>
                <Button size="sm" variant="ghost" icon={Presentation} as={Link} to={`/brief?for=${lead.id}`} title="A Greek presentation for this lead">
                  Brief
                </Button>
                <span className="ml-auto text-[11.5px] text-fg-subtle">DMs are always sent by hand</span>
              </div>
            ) : (
              <div className="animate-pop-in flex flex-wrap items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2.5">
                <CheckCircle2 size={16} className="text-accent" />
                <span className="mr-auto text-[13px] font-medium text-fg">Did you send it on {DM_APP_LABEL[channel]}?</span>
                <Button size="xs" variant="primary" loading={busy === 'dm'} onClick={markSentByHand}>
                  Yes, log it as sent
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setAwaitingConfirm(false)}>
                  Not yet
                </Button>
                <Button size="xs" variant="ghost" icon={ExternalLink} onClick={copyAndOpen}>
                  Again
                </Button>
              </div>
            )}
          </div>
        )}

        {isPhone && (
          <div className="space-y-2.5 rounded-lg border border-border bg-surface-2/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-medium text-fg">
                <PhoneCall size={14} className="text-fg-subtle" /> Log a call
              </div>
              {lead.phone && (
                <Button size="xs" as="a" href={telLink(lead.phone)} icon={Phone}>
                  Call {lead.phone}
                </Button>
              )}
            </div>
            <Tabs variant="segment" size="sm" tabs={CALL_OUTCOMES} value={outcome} onChange={setOutcome} />
            <textarea
              value={callNote}
              onChange={(e) => setCallNote(e.target.value)}
              rows={2}
              placeholder={outcome === 'call_back' ? 'When should we call back? Who to ask for?' : 'What did they say? (optional)'}
              className={cn(inputBase, 'px-2.5 py-2 text-[13px]')}
            />
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] text-fg-subtle">{outcome === 'call_back' && !lead.next_action_at ? 'Sets a follow-up for tomorrow' : ''}</span>
              <Button size="sm" variant="primary" icon={PhoneCall} loading={busy === 'call'} onClick={logCall}>
                Log call
              </Button>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}

export default Composer;
