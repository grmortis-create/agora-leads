import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const API = process.env.AGORA_API || 'http://127.0.0.1:5177';

export default defineConfig({
  root: here('.'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': here('../shared'),
      '@': here('./src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5176,
    strictPort: false,
    fs: { allow: [here('..')] },
    proxy: {
      '/api': {
        target: API,
        changeOrigin: true,
        // Server-Sent Events must stream through the proxy without buffering.
        timeout: 0,
        proxyTimeout: 0,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.url?.startsWith('/api/events')) proxyReq.setHeader('accept-encoding', 'identity');
          });
          proxy.on('proxyRes', (proxyRes) => {
            // Headers are copied to the client response after this hook; do not flush here.
            if (String(proxyRes.headers['content-type'] || '').includes('text/event-stream')) {
              proxyRes.headers['cache-control'] = 'no-cache, no-transform';
              proxyRes.headers['x-accel-buffering'] = 'no';
            }
          });
          proxy.on('error', (err, req, res) => {
            try {
              if (res && !res.headersSent && res.writeHead) {
                res.writeHead(502, { 'content-type': 'application/json' });
                res.end(JSON.stringify({ error: `API server is not reachable (${API.replace(/^https?:\/\//, '')}). Is it running?` }));
              }
            } catch { /* socket already closed */ }
          });
        },
      },
    },
  },
  build: {
    outDir: here('./dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Only group what every page shares; page-specific libraries (recharts, leaflet) stay lazy.
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('lucide-react')) return 'icons';
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)[\\/]/.test(id)) return 'react';
          return undefined;
        },
      },
    },
  },
});
