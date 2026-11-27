import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import './index.css';
import App from './App.jsx';
import { ThemeProvider, useTheme } from '@/lib/theme.jsx';
import { EventsProvider } from '@/lib/events.jsx';
import { OutboxProvider, JobsProvider, InboxProvider } from '@/lib/status.jsx';

function ThemedToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        style: { borderRadius: 12, fontSize: 13.5 },
      }}
    />
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <EventsProvider>
        <OutboxProvider>
          <JobsProvider>
            <InboxProvider>
              <App />
              <ThemedToaster />
            </InboxProvider>
          </JobsProvider>
        </OutboxProvider>
      </EventsProvider>
    </ThemeProvider>
  </StrictMode>,
);
