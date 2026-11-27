import { Link } from 'react-router-dom';
import { Search, Sun, Moon, Loader2 } from 'lucide-react';
import { useTheme } from '@/lib/theme.jsx';
import { useJobs } from '@/lib/status.jsx';
import { useEvents } from '@/lib/events.jsx';
import { cn } from '@/lib/cn.js';
import { Kbd } from '@/components/ui/Misc.jsx';
import { Tooltip } from '@/components/ui/Tooltip.jsx';
import { ProgressBar } from '@/components/ui/Misc.jsx';
import { AutoSendPill } from './AutoSend.jsx';

function RunningJobs() {
  const { running } = useJobs() || { running: [] };
  if (!running.length) return null;
  const j = running[0];
  const pct = j.total ? Math.round(((j.progress || 0) / j.total) * 100) : null;
  return (
    <Tooltip content={running.map((x) => x.title || x.type).join(' · ')} side="bottom">
      <Link
        to="/jobs"
        className="flex h-8 items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 pl-2.5 pr-3 text-[12.5px] font-medium text-fg hover:bg-sky-500/15"
      >
        <Loader2 size={14} className="animate-spin text-sky-500" />
        <span className="hidden max-w-[180px] truncate lg:inline">{j.title || j.type}</span>
        {pct != null && <ProgressBar value={pct} color="#0ea5e9" height={4} className="hidden w-12 lg:block" />}
        {running.length > 1 && <span className="num text-fg-subtle">+{running.length - 1}</span>}
      </Link>
    </Tooltip>
  );
}

export function Topbar({ onSearch }) {
  const { theme, toggle } = useTheme();
  const { connected } = useEvents();
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-bg/80 px-6 backdrop-blur-md">
      <button
        onClick={onSearch}
        className="flex h-9 w-full max-w-[440px] items-center gap-2.5 rounded-lg border border-border bg-surface-2/70 px-3 text-left text-[13px] text-fg-subtle transition-colors hover:border-border-strong hover:text-fg-muted"
      >
        <Search size={15} />
        <span className="flex-1 truncate">Search leads, jump to a page, run an action…</span>
        <span className="flex items-center gap-1">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      <div className="ml-auto flex items-center gap-2">
        <RunningJobs />
        <AutoSendPill />
        <Tooltip content={connected ? 'Live updates connected' : 'Live updates reconnecting…'} side="bottom">
          <span className="grid h-8 w-6 place-items-center">
            <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-emerald-500' : 'animate-pulse-dot bg-amber-500')} />
          </span>
        </Tooltip>
        <Tooltip content={theme === 'dark' ? 'Light theme' : 'Dark theme'} side="bottom">
          <button
            onClick={toggle}
            className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-surface-2 text-fg-muted hover:text-fg"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </Tooltip>
      </div>
    </header>
  );
}

export default Topbar;
