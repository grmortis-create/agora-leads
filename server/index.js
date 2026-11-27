// Agora Leads server. Serves the API on /api and the built client from client/dist.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { ROOT_DIR, DATA_DIR } from './db.js';
import { sseHandler } from './events.js';

const PORT = Number(process.env.PORT || 5177);
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true, dataDir: DATA_DIR }));
app.get('/api/events', sseHandler);

// Every file in server/routes exports an express.Router() as default; all are mounted on /api.
const routesDir = path.join(ROOT_DIR, 'server', 'routes');
for (const file of fs.readdirSync(routesDir).filter((f) => f.endsWith('.js')).sort()) {
  const mod = await import(pathToFileURL(path.join(routesDir, file)).href);
  if (mod.default) app.use('/api', mod.default);
  else console.warn(`[routes] ${file} has no default export`);
}

app.use('/api', (req, res) => res.status(404).json({ error: `No API route ${req.method} ${req.path}` }));

// Errors thrown in async handlers (Express 5 forwards rejected promises here).
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(`[api] ${req.method} ${req.path}: ${status} ${err.message}`, status === 500 ? err.stack : '');
  if (res.headersSent) return next(err);
  res.status(status).json({ error: String(err.message || err), ...(err.existing_id ? { existing_id: err.existing_id } : {}) });
});

const dist = path.join(ROOT_DIR, 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  app.get('/', (req, res) => res.type('text').send('Client is not built. Run "npm run build", or use "npm run dev" and open http://127.0.0.1:5176'));
}

// Background workers (outbox sender, follow-ups, reply checker).
const { startScheduler } = await import('./outreach/scheduler.js');
const { seedTemplates } = await import('./outreach/templates.js');
seedTemplates();
// Scores follow the current rules (need of the trade, platforms, new businesses).
const { rescoreAll } = await import('./db.js');
rescoreAll();

app.listen(PORT, HOST, () => {
  console.log(`\n  Agora Leads is running:  http://${HOST}:${PORT}\n  Data folder:             ${DATA_DIR}\n`);
  startScheduler();
  // "Start Agora Leads.bat" sets AGORA_OPEN=1 so the browser opens when the server is ready.
  if (process.env.AGORA_OPEN === '1' && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', `http://${HOST}:${PORT}`], { detached: true, stdio: 'ignore' }).unref();
  }
});
