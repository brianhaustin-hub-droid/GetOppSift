import type { RequestHandler } from 'express';

// JSON body parser that works on both Node.js and Cloudflare Workers.
//
// express.json() uses body-parser -> raw-body -> iconv-lite. iconv-lite fails
// to load under Cloudflare's nodejs_compat runtime ("require_streams is not a
// function"), so the Worker entry uses this small parser instead. Behaviour for
// OppSift requests is the same: JSON bodies up to 15 MB, empty bodies become
// {}, and malformed JSON returns 400 without touching the API error handler.

const MAX_BODY_BYTES = 15 * 1024 * 1024;

export function jsonBodyParser(): RequestHandler {
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }

    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      next();
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let finished = false;

    const fail = (status: number, code: string, message: string) => {
      if (finished) return;
      finished = true;
      res.status(status).json({ ok: false, error: { code, message } });
    };

    req.on('data', (chunk: Buffer | string) => {
      if (finished) return;
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        fail(413, 'payload_too_large', 'Request body is too large.');
        req.resume?.();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (finished) return;
      finished = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        req.body = {};
        (req as any).rawBody = '';
        next();
        return;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        req.body = parsed;
        (req as any).rawBody = raw;
        next();
      } catch {
        res.status(400).json({
          ok: false,
          error: { code: 'invalid_json', message: 'Request body must be valid JSON.' },
        });
      }
    });

    req.on('error', () => {
      fail(400, 'invalid_request_body', 'Unable to read the request body.');
    });
  };
}
