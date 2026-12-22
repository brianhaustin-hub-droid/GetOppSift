// Traditional Node.js entry point.
//
// Used for local development (`bun run dev`) and for local production-mode runs
// (`bun run start`). Cloudflare Workers do NOT use this file: production and
// staging on Cloudflare execute worker.ts, which uses the same Express app
// factory (server/oppsiftApp.ts) and serves the Vite build through Workers
// Static Assets instead of express.static.

import './server/env';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createOppSiftApiApp } from './server/oppsiftApp';
import { IS_PROD } from './server/middleware/security';
import { logPreviewConfigurationStatus } from './server/env';
import { logSupabaseConfigurationStatus } from './server/config/supabase';
import { Opportunity } from './src/types/opportunity';

logPreviewConfigurationStatus();
logSupabaseConfigurationStatus();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const publishedOpportunitiesCatalog: Opportunity[] = [];

async function startServer() {
  const app = createOppSiftApiApp(publishedOpportunitiesCatalog);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    // Missing built assets must return 404, not the SPA HTML.
    app.get('/assets/*', (_req, res) => {
      res.status(404).type('text/plain').send('Asset not found.');
    });
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `OppSift server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'non-production'})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}; shutting down gracefully.`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start OppSift server:', err);
  process.exit(1);
});
