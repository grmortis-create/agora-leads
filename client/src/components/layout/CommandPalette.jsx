import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { Search, Plus, Radar, Zap, Sun, Moon, MailCheck, UserPlus, Loader2 } from 'lucide-react';
import { api, qs } from '@/lib/api.js';
import { useDebounced } from '@/lib/hooks.js';
import { useTheme } from '@/lib/theme.jsx';
import { useOutbox } from '@/lib/status.jsx';
import { useLeadDrawer } from '@/lib/drawer.js';
import { categoryLabel, statusOf } from '@/lib/format.js';
import { useOverlayEscape } from '@/components/ui/Dialog.jsx';
import { Kbd } from '@/components/ui/Misc.jsx';
import { toast } from 'sonner';
import { NAV } from './Sidebar.jsx';
import { useAutoSendToggle } from './AutoSend.jsx';

export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return [open, setOpen];
}

export function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { theme, toggle: toggleTheme } = useTheme();
  const outbox = useOutbox();
  const toggleAuto = useAutoSendToggle();
  const { openLead } = useLeadDrawer();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 180);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(false);
  useOverlayEscape(open, onClose);

  useEffect(() => {
    if (!open) {
      setQ('');
      setLeads([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = dq.trim();
    if (term.length < 2) {
      setLeads([]);
      return;
    }
    const c = new AbortController();
    setLoading(true);
    api
      .get(`/leads${qs({ q: term, limit: 8, dnc: 'all', sort: '-score' })}`, { signal: c.signal })
      .then((r) => setLeads(r?.items || []))
      .catch(() => setLeads([]))
      .finally(() => !c.signal.aborted && setLoading(false));
    return () => c.abort();
  }, [dq, open]);

  if (!open) return null;
  const run = (fn) => () => {
    onClose();
    fn();
  };
  const autoOn = !!outbox?.status?.auto_send;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-[12vh]">
      <div className="animate-fade-in fixed inset-0 bg-[var(--backdrop)] backdrop-blur-[2px]" onMouseDown={onClose} />
      <Command
        label="Command palette"
        className="animate-pop-in relative w-full max-w-[620px] overflow-hidden rounded-2xl border border-border bg-elevated shadow-[var(--shadow-pop)]"
        loop
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          {loading ? <Loader2 size={17} className="animate-spin text-fg-subtle" /> : <Search size={17} className="text-fg-subtle" />}
          <Command.Input
            autoFocus
            value={q}
            onValueChange={setQ}
            placeholder="Search leads, pages, actions…"
            className="h-13 flex-1 bg-transparent py-4 text-[15px] text-fg outline-none placeholder:text-fg-subtle"
          />
          <Kbd>Esc</Kbd>
        </div>
        <Command.List className="max-h-[420px] overflow-y-auto overscroll-contain py-2">
          <Command.Empty className="px-4 py-10 text-center text-sm text-fg-subtle">{loading ? 'Searching…' : 'No results.'}</Command.Empty>

          {leads.length > 0 && (
            <Command.Group heading="Leads">
              {leads.map((l) => (
                <Command.Item key={l.id} value={`lead-${l.id} ${l.name}`} keywords={[q]} onSelect={run(() => openLead(l.id))}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: statusOf(l.status).color }} />
                  <span className="min-w-0 flex-1 truncate">{l.name}</span>
                  <span className="truncate text-xs text-fg-subtle">
                    {[categoryLabel(l.category), l.city].filter(Boolean).join(' · ')}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          <Command.Group heading="Actions">
            <Command.Item value="new lead add manually" onSelect={run(() => navigate('/finder?source=manual'))}>
              <UserPlus size={16} className="text-fg-muted" /> New lead
            </Command.Item>
            <Command.Item value="new search finder find businesses" onSelect={run(() => navigate('/finder'))}>
              <Radar size={16} className="text-fg-muted" /> New search
            </Command.Item>
            <Command.Item value={`toggle auto-send ${autoOn ? 'off' : 'on'}`} onSelect={run(() => toggleAuto(!autoOn))}>
              <Zap size={16} className="text-fg-muted" /> Turn auto-send {autoOn ? 'OFF' : 'ON'}
            </Command.Item>
            <Command.Item
              value="check replies now inbox imap"
              onSelect={run(async () => {
                try {
                  const r = await api.post('/outbox/check-replies');
                  toast.success(`Checked ${r?.checked ?? 0} messages · ${r?.new_replies ?? 0} new replies`);
                } catch (e) {
                  toast.error(e.message);
                }
              })}
            >
              <MailCheck size={16} className="text-fg-muted" /> Check replies now
            </Command.Item>
            <Command.Item value="toggle theme dark light" onSelect={run(toggleTheme)}>
              {theme === 'dark' ? <Sun size={16} className="text-fg-muted" /> : <Moon size={16} className="text-fg-muted" />}
              Switch to {theme === 'dark' ? 'light' : 'dark'} theme
            </Command.Item>
            <Command.Item value="new template" onSelect={run(() => navigate('/templates?new=1'))}>
              <Plus size={16} className="text-fg-muted" /> New template
            </Command.Item>
          </Command.Group>

          <Command.Group heading="Go to">
            {NAV.map((n) => (
              <Command.Item key={n.to} value={`go ${n.label}`} onSelect={run(() => navigate(n.to))}>
                <n.icon size={16} className="text-fg-muted" /> {n.label}
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
        <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[11.5px] text-fg-subtle">
          <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
          <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> open</span>
          <span className="ml-auto flex items-center gap-1.5"><Kbd>Ctrl</Kbd><Kbd>K</Kbd> toggle</span>
        </div>
      </Command>
    </div>,
    document.body,
  );
}

export default CommandPalette;
