import { useCallback } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api.js';
import { useEvents } from '@/lib/events.jsx';
import { copyText, dmOpenUrl, leadFromMessage, DM_APP_LABEL } from '@/lib/links.js';
import { useConfirm } from '@/components/ui/Dialog.jsx';

export const isDm = (channel) => channel !== 'email';

/** Label for the primary send action of a message. */
export function sendLabel(m, short = false) {
  if (m.channel === 'email') return 'Send now';
  if (m.channel === 'phone') return 'Copy & call';
  return short ? 'Copy & open' : `Copy & open ${DM_APP_LABEL[m.channel] || 'app'}`;
}

/**
 * Email: confirm + POST /messages/:id/send (SMTP).
 * DM channels: copy the text, open the app, ask "Did you send it?" -> /send marks it as sent by hand.
 * Returns true when the message was sent / marked as sent.
 */
export function useSendMessage() {
  const confirm = useConfirm();
  const { publish } = useEvents();

  return useCallback(
    async (m) => {
      if (m.channel === 'email') {
        const ok = await confirm({
          title: 'Send this e-mail now?',
          body: (
            <span>
              It goes out immediately to <b className="text-fg">{m.to_addr || m.lead_email || 'the lead'}</b>, even when auto-send is off.
            </span>
          ),
          confirmText: 'Send now',
        });
        if (!ok) return false;
        try {
          await api.post(`/messages/${m.id}/send`);
          toast.success(`E-mail sent to ${m.lead_name || m.to_addr}`);
          publish('message', { id: m.id, lead_id: m.lead_id, status: 'sent', local: true });
          return true;
        } catch (e) {
          toast.error(`Sending failed: ${e.message}`);
          publish('message', { id: m.id, lead_id: m.lead_id, status: 'failed', local: true });
          return false;
        }
      }

      const text = m.body || '';
      await copyText(text, null);
      const url = dmOpenUrl(m.channel, leadFromMessage(m), text);
      if (url) window.open(url, '_blank', 'noopener');
      toast.success(url ? 'Message copied. Paste it in the chat.' : 'Message copied to clipboard');
      const ok = await confirm({
        title: 'Did you send it?',
        body: `If you sent the message to ${m.lead_name || 'the lead'}, it will be marked as sent by hand and logged in the timeline.`,
        confirmText: 'Yes, I sent it',
        cancelText: 'Not yet',
      });
      if (!ok) return false;
      try {
        await api.post(`/messages/${m.id}/send`);
        toast.success('Marked as sent');
        publish('message', { id: m.id, lead_id: m.lead_id, status: 'sent', local: true });
        publish('lead', { id: m.lead_id, action: 'updated', local: true });
        return true;
      } catch (e) {
        toast.error(e.message);
        return false;
      }
    },
    [confirm, publish],
  );
}
