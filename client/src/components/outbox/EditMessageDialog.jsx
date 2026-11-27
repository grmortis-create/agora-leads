import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PenLine } from 'lucide-react';
import { api } from '@/lib/api.js';
import { channelLabel, wordCount } from '@/lib/format.js';
import { Dialog, Button, Input, Textarea, Field, ChannelIcon } from '@/components/ui/index.js';

export function EditMessageDialog({ message, onClose, onSaved }) {
  const [form, setForm] = useState({ to_addr: '', subject: '', body: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (message) setForm({ to_addr: message.to_addr || '', subject: message.subject || '', body: message.body || '' });
  }, [message]);
  if (!message) return null;
  const isEmail = message.channel === 'email';
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setBusy(true);
    try {
      const body = { body: form.body, to_addr: form.to_addr };
      if (isEmail) body.subject = form.subject;
      const r = await api.patch(`/messages/${message.id}`, body);
      toast.success('Message saved');
      onSaved?.(r?.message);
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      icon={PenLine}
      title={`Edit message to ${message.lead_name || 'lead'}`}
      description={
        <span className="inline-flex items-center gap-1.5">
          <ChannelIcon channel={message.channel} size={13} /> {channelLabel(message.channel)}
          {message.step > 0 && ` · follow-up #${message.step}`}
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!form.body.trim()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="To">
          <Input value={form.to_addr} onChange={set('to_addr')} placeholder={isEmail ? 'name@example.gr' : 'Handle / number'} />
        </Field>
        {isEmail && (
          <Field label="Subject">
            <Input value={form.subject} onChange={set('subject')} />
          </Field>
        )}
        <Field
          label="Message"
          right={
            <span className="num text-[11.5px] text-fg-subtle">
              {form.body.length} chars · {wordCount(form.body)} words
            </span>
          }
        >
          <Textarea value={form.body} onChange={set('body')} rows={12} className="min-h-64" />
        </Field>
      </div>
    </Dialog>
  );
}

export default EditMessageDialog;
