import { Suspense, lazy } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { useEvent } from '@/lib/events.jsx';
import { useLocalStorage } from '@/lib/hooks.js';
import { useLeadDrawer } from '@/lib/drawer.js';
import { Spinner } from '@/components/ui/Misc.jsx';
import { ConfirmProvider } from '@/components/ui/Dialog.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { Sidebar } from './Sidebar.jsx';
import { Topbar } from './Topbar.jsx';
import { CommandPalette, useCommandPalette } from './CommandPalette.jsx';

const LeadDrawer = lazy(() => import('@/components/lead/LeadDrawer.jsx'));

const LEVEL = { success: toast.success, error: toast.error, warn: toast.warning, warning: toast.warning, info: toast.info };

function LiveToasts() {
  const { openLead } = useLeadDrawer();
  useEvent('toast', (d) => {
    if (!d?.text) return;
    (LEVEL[d.level] || toast)(d.text);
  });
  useEvent('reply', (d) => {
    if (!d) return;
    const cls = d.classification?.label || d.classification;
    toast(`New reply from ${d.lead_name || d.from || 'a lead'}`, {
      description: [d.subject, typeof cls === 'string' ? cls.replace(/_/g, ' ') : null].filter(Boolean).join(' · ') || undefined,
      duration: 12000,
      action: d.lead_id ? { label: 'Open', onClick: () => openLead(d.lead_id) } : undefined,
    });
  });
  return null;
}

export function PageFallback() {
  return (
    <div className="grid h-[50vh] place-items-center">
      <Spinner size={22} />
    </div>
  );
}

export function AppShell() {
  const [collapsed, setCollapsed] = useLocalStorage('agora.sidebarCollapsed', false);
  const [paletteOpen, setPaletteOpen] = useCommandPalette();
  const { leadId, closeLead } = useLeadDrawer();
  const loc = useLocation();
  const fullBleed = loc.pathname.startsWith('/map') || loc.pathname.startsWith('/pipeline');

  return (
    <ConfirmProvider>
    <div className="flex min-h-screen bg-bg">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onSearch={() => setPaletteOpen(true)} />
        <main className={fullBleed ? 'min-w-0 flex-1 px-6 py-6' : 'mx-auto w-full min-w-0 max-w-[1600px] flex-1 px-6 py-7 xl:px-8'}>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <LiveToasts />
      {leadId ? (
        <ErrorBoundary key={leadId}>
          <Suspense fallback={null}>
            <LeadDrawer leadId={leadId} onClose={closeLead} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </div>
    </ConfirmProvider>
  );
}

export default AppShell;
