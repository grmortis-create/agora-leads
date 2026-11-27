import { lazy } from 'react';
import { createBrowserRouter, RouterProvider, Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { EmptyState } from '@/components/ui/EmptyState.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { RouteError } from '@/components/layout/ErrorBoundary.jsx';

const Dashboard = lazy(() => import('@/pages/Dashboard.jsx'));
const Finder = lazy(() => import('@/pages/Finder.jsx'));
const Leads = lazy(() => import('@/pages/Leads.jsx'));
const Pipeline = lazy(() => import('@/pages/Pipeline.jsx'));
const MapPage = lazy(() => import('@/pages/MapPage.jsx'));
const Outbox = lazy(() => import('@/pages/Outbox.jsx'));
const Inbox = lazy(() => import('@/pages/Inbox.jsx'));
const Templates = lazy(() => import('@/pages/Templates.jsx'));
const Quotes = lazy(() => import('@/pages/Quotes.jsx'));
const Brief = lazy(() => import('@/pages/Brief.jsx'));
const Jobs = lazy(() => import('@/pages/Jobs.jsx'));
const Settings = lazy(() => import('@/pages/Settings.jsx'));

function NotFound() {
  return (
    <EmptyState
      icon={Compass}
      title="Page not found"
      description="This page does not exist."
      action={
        <Button as={Link} to="/" variant="primary">
          Go to dashboard
        </Button>
      }
    />
  );
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Dashboard />, errorElement: <RouteError /> },
      { path: 'finder', element: <Finder />, errorElement: <RouteError /> },
      { path: 'leads', element: <Leads />, errorElement: <RouteError /> },
      { path: 'pipeline', element: <Pipeline />, errorElement: <RouteError /> },
      { path: 'map', element: <MapPage />, errorElement: <RouteError /> },
      { path: 'outbox', element: <Outbox />, errorElement: <RouteError /> },
      { path: 'inbox', element: <Inbox />, errorElement: <RouteError /> },
      { path: 'templates', element: <Templates />, errorElement: <RouteError /> },
      { path: 'quotes', element: <Quotes />, errorElement: <RouteError /> },
      { path: 'brief', element: <Brief />, errorElement: <RouteError /> },
      { path: 'jobs', element: <Jobs />, errorElement: <RouteError /> },
      { path: 'settings', element: <Settings />, errorElement: <RouteError /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
