import './server/env';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createOppSiftBaseApp } from './server/createApp';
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
  const { app, apiErrorHandler } = createOppSiftBaseApp(publishedOpportunitiesCatalog);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.use('/api', apiErrorHandler);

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
