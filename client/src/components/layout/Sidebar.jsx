import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Radar,
  Users,
  SquareKanban,
  Map as MapIcon,
  Send,
  Inbox,
  FileText,
  Calculator,
  Cpu,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
} from 'lucide-react';
import { cn } from '@/lib/cn.js';
import { useOutbox, useJobs, useInbox } from '@/lib/status.jsx';
import { Tooltip } from '@/components/ui/Tooltip.jsx';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/finder', label: 'Finder', icon: Radar },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/pipeline', label: 'Pipeline', icon: SquareKanban },
  { to: '/map', label: 'Map', icon: MapIcon },
  { to: '/outbox', label: 'Outbox', icon: Send, badge: 'outbox' },
  { to: '/inbox', label: 'Inbox', icon: Inbox, badge: 'inbox' },
  { to: '/templates', label: 'Templates', icon: FileText },
  { to: '/quotes', label: 'Quotes', icon: Calculator },
  { to: '/brief', label: 'Brief', icon: Presentation },
  { to: '/jobs', label: 'Jobs', icon: Cpu, badge: 'jobs' },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Logo({ collapsed }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-accent-gradient shadow-[0_6px_18px_-6px_rgb(168_85_247/0.7)]">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19.5 12 4.5l7 15M7.8 14h8.4" />
        </svg>
      </span>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="text-[15px] font-semibold tracking-[-0.02em] text-fg">
            Agora <span className="text-gradient">Leads</span>
          </div>
          <div className="truncate text-[11px] text-fg-subtle">Find · pitch · win local clients</div>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ collapsed, onToggle }) {
  const { status } = useOutbox() || {};
  const { running } = useJobs() || { running: [] };
  const { unseen } = useInbox();
  const badges = {
    outbox: status?.queued || 0,
    inbox: unseen || 0,
    jobs: running.length,
  };

  return (
    <aside
      className={cn(
        'sticky top-0 flex h-screen shrink-0 flex-col border-r border-border bg-surface/40 backdrop-blur transition-[width] duration-200',
        collapsed ? 'w-[64px]' : 'w-[232px]',
      )}
    >
      <div className={cn('flex h-14 items-center', collapsed ? 'justify-center px-0' : 'px-4')}>
        <Logo collapsed={collapsed} />
      </div>
      <nav className="mt-2 flex flex-1 flex-col gap-0.5 overflow-y-auto px-2.5">
        {NAV.map((item) => {
          const count = item.badge ? badges[item.badge] : 0;
          const link = (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'group relative flex h-9 items-center gap-3 rounded-lg text-[13.5px] font-medium transition-colors duration-150',
                  collapsed ? 'justify-center px-0' : 'px-2.5',
                  isActive ? 'bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--border)]' : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute -left-2.5 top-2 bottom-2 w-[3px] rounded-r-full bg-accent-gradient" />}
                  <item.icon size={17} strokeWidth={isActive ? 2.1 : 1.8} className={cn('shrink-0', isActive && 'text-accent')} />
                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  {count > 0 &&
                    (collapsed ? (
                      <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-fuchsia-500 ring-2 ring-bg" />
                    ) : (
                      <span
                        className={cn(
                          'num grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold',
                          item.badge === 'inbox' ? 'bg-fuchsia-500/90 text-white' : item.badge === 'jobs' ? 'bg-sky-500/15 text-sky-500' : 'bg-surface-3 text-fg-muted',
                        )}
                      >
                        {count}
                      </span>
                    ))}
                </>
              )}
            </NavLink>
          );
          return collapsed ? (
            <Tooltip key={item.to} content={count ? `${item.label} · ${count}` : item.label} side="right" delay={80} className="w-full">
              <div className="w-full">{link}</div>
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>
      <div className={cn('border-t border-border p-2.5', collapsed && 'flex justify-center')}>
        <button
          onClick={onToggle}
          className={cn('flex h-8 items-center gap-2 rounded-lg px-2 text-[12.5px] text-fg-subtle hover:bg-surface-2 hover:text-fg', !collapsed && 'w-full')}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          {!collapsed && 'Collapse'}
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
