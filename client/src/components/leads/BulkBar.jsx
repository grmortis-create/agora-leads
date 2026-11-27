import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { X, Tag, ScanSearch, Contact, Wand2, Ban, Trash2, CircleDot, Plus, Minus } from 'lucide-react';
import { STATUSES } from '@shared/constants.js';
import { useLeadActions } from '@/lib/leads.js';
import { pluralize } from '@/lib/format.js';
import { Popover, MenuItem, MenuLabel, Button, Input, useConfirm } from '@/components/ui/index.js';

function BarButton({ icon: Icon, children, onClick, danger, busy }) {
  return (
    <Button size="sm" variant="ghost" icon={Icon} loading={busy} onClick={onClick} className={danger ? 'text-red-500 hover:bg-red-500/10 hover:text-red-500' : 'text-fg'}>
      {children}
    </Button>
  );
}

export function BulkBar({ ids, onClear, onPitch, tags = [] }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { bulk } = useLeadActions();
  const [busy, setBusy] = useState(null);
  const [tag, setTag] = useState('');
  const n = ids.length;
  if (!n) return null;

  const run = async (action, value, { clear = false, label } = {}) => {
    setBusy(action);
    try {
      const r = await bulk(ids, action, value);
      if (r?.job_id) {
        toast.success(label || 'Started', { description: 'Follow the progress in Jobs.', action: { label: 'View job', onClick: () => navigate('/jobs') } });
      } else {
        toast.success(label || `Updated ${pluralize(r?.affected ?? n, 'lead')}`);
      }
      if (clear) onClear();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <div className="animate-pop-in pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-border-strong bg-elevated/95 px-2 py-1.5 shadow-[var(--shadow-pop)] backdrop-blur">
        <span className="flex shrink-0 items-center gap-2 pl-2 pr-3 text-[13px] font-medium">
          <span className="num grid h-6 min-w-6 place-items-center rounded-md bg-accent-gradient px-1.5 text-xs font-semibold text-white">{n}</span>
          selected
        </span>
        <span className="mx-1 h-5 w-px shrink-0 bg-border" />

        <Popover side="top" width={280} trigger={({ toggle }) => <BarButton icon={CircleDot} onClick={toggle} busy={busy === 'status'}>Status</BarButton>}>
          {({ close }) => (
            <>
              <MenuLabel>Set status</MenuLabel>
              {STATUSES.map((s) => (
                <MenuItem
                  key={s.key}
                  color={s.color}
                  hint={s.hint}
                  onClick={() => {
                    close();
                    run('status', s.key, { label: `${pluralize(n, 'lead')} → ${s.label}` });
                  }}
                >
                  {s.label}
                </MenuItem>
              ))}
            </>
          )}
        </Popover>

        <Popover side="top" width={260} trigger={({ toggle }) => <BarButton icon={Tag} onClick={toggle} busy={busy === 'tag' || busy === 'untag'}>Tag</BarButton>}>
          {({ close }) => (
            <div className="p-2">
              <Input size="sm" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Tag name" autoFocus />
              <div className="mt-2 flex gap-1.5">
                <Button
                  size="xs"
                  variant="secondary"
                  icon={Plus}
                  disabled={!tag.trim()}
                  className="flex-1 justify-center"
                  onClick={() => {
                    close();
                    run('tag', tag.trim(), { label: `Tagged ${pluralize(n, 'lead')} #${tag.trim()}` });
                  }}
                >
                  Add
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  icon={Minus}
                  disabled={!tag.trim()}
                  className="flex-1 justify-center"
                  onClick={() => {
                    close();
                    run('untag', tag.trim(), { label: `Removed #${tag.trim()}` });
                  }}
                >
                  Remove
                </Button>
              </div>
              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1 border-t border-border pt-2">
                  {tags.slice(0, 16).map((t) => (
                    <button key={t.value} type="button" onClick={() => setTag(t.value)} className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11.5px] text-fg-muted hover:text-fg">
                      #{t.value}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Popover>

        <BarButton icon={ScanSearch} busy={busy === 'audit'} onClick={() => run('audit', undefined, { label: `Auditing ${pluralize(n, 'website')}…` })}>
          Audit
        </BarButton>
        <BarButton icon={Contact} busy={busy === 'enrich'} onClick={() => run('enrich', undefined, { label: `Finding contacts for ${pluralize(n, 'lead')}…` })}>
          Find contacts
        </BarButton>
        <BarButton icon={Contact} busy={busy === 'verify'} onClick={() => run('verify', 'claude', { label: `Checking the contacts of ${ids.length} leads` })}>
          Check with Claude
        </BarButton>
        <BarButton icon={Contact} busy={busy === 'deep'} onClick={() => run('deep', undefined, { label: `Deep check of ${ids.length} leads (about 1 minute for each one)` })}>
          Deep check
        </BarButton>
        <Button size="sm" variant="primary" icon={Wand2} onClick={onPitch} className="mx-1">
          Write pitches
        </Button>
        <span className="mx-1 h-5 w-px shrink-0 bg-border" />
        <BarButton
          icon={Ban}
          busy={busy === 'dnc'}
          onClick={async () => {
            const ok = await confirm({
              title: `Mark ${pluralize(n, 'lead')} as do-not-contact?`,
              body: 'Their e-mails, phones and handles go on the suppression list, queued messages are cancelled, and they will be hidden from the lists and the Finder.',
              confirmText: 'Do not contact',
              danger: true,
            });
            if (ok) run('dnc', true, { clear: true, label: `${pluralize(n, 'lead')} marked do-not-contact` });
          }}
        >
          Do not contact
        </BarButton>
        <BarButton
          icon={Trash2}
          danger
          busy={busy === 'delete'}
          onClick={async () => {
            const ok = await confirm({
              title: `Delete ${pluralize(n, 'lead')}?`,
              body: 'Their timeline, notes and messages are deleted too. This cannot be undone. Tip: use “Do not contact” to keep the history and never contact them again.',
              confirmText: 'Delete',
              danger: true,
            });
            if (ok) run('delete', undefined, { clear: true, label: `Deleted ${pluralize(n, 'lead')}` });
          }}
        >
          Delete
        </BarButton>
        <Button size="icon-sm" variant="ghost" onClick={onClear} aria-label="Clear selection" className="ml-1">
          <X size={15} />
        </Button>
      </div>
    </div>
  );
}

export default BulkBar;
