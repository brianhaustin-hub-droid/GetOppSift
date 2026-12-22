import { createOppSiftBaseApp } from './createApp';
import type { Opportunity } from '../src/types/opportunity';

/**
 * Builds the complete OppSift Express application: base routes, then the API
 * error handler and the JSON 404 for unknown /api routes.
 *
 * Both the Cloudflare Worker entry (worker.ts) and the traditional Node.js
 * entry (server.ts) use this function so the API behaves the same everywhere.
 * Static files and SPA fallback are NOT registered here: the Worker serves them
 * through Cloudflare Workers Static Assets, and server.ts serves them from dist/.
 */
export function createOppSiftApiApp(catalog: Opportunity[] = []) {
  const { app, apiErrorHandler } = createOppSiftBaseApp(catalog);

  // API error handler and API 404 must run before any SPA fallback so unknown
  // /api/* requests never receive index.html.
  app.use('/api', apiErrorHandler);
  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: { code: 'not_found', message: 'API route not found.' },
    });
  });

  return app;
}
