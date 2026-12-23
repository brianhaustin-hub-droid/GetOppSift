import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createOppSiftBaseApp } from '../server/createApp';
import { validateLinkedInProfileUrl } from '../src/utils/validation';
import {
  IDENTITY_STATUS_META,
  LINKEDIN_STATUS_META,
  getIdentityLabel,
  getIdentityTone,
  getLinkedInLabel,
  getLinkedInTone,
} from '../src/utils/verificationStatus';

let server: http.Server;
let baseUrl = '';

async function jsonReq(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

before(async () => {
  const { app, apiErrorHandler } = createOppSiftBaseApp([]);
  app.use('/api', apiErrorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral port');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Identity Verification UI — Validation, Status Helpers & Contract Parity', () => {
  it('validates LinkedIn URLs identically to the backend contract', () => {
    const validCases = [
      'https://www.linkedin.com/in/ada-lovelace',
      'https://linkedin.com/in/ada-lovelace/',
      'https://www.linkedin.com/in/grace_hopper-99',
      'https://www.linkedin.com/in/ab',
    ];
    for (const url of validCases) {
      const res = validateLinkedInProfileUrl(url);
      assert.equal(res.valid, true, `Expected valid: ${url}`);
      assert.ok(res.normalizedUrl.startsWith('https://www.linkedin.com/in/'));
    }

    const invalidCases = [
      '',
      'http://www.linkedin.com/in/ada-lovelace',
      'https://example.com/in/ada-lovelace',
      'https://www.linkedin.com/pub/ada-lovelace/1/2/3',
      'https://www.linkedin.com/in/a',
      'not-a-url',
      'https://www.linkedin.com/company/oppsift',
    ];
    for (const url of invalidCases) {
      const res = validateLinkedInProfileUrl(url);
      assert.equal(res.valid, false, `Expected invalid: ${url}`);
      assert.ok(res.error && res.error.length > 0);
    }
  });

  it('maps identity and LinkedIn lifecycle states to distinct semantic labels and tones', () => {
    assert.equal(getIdentityTone('not_started'), 'neutral');
    assert.equal(getIdentityTone('action_required'), 'warning');
    assert.equal(getIdentityTone('verification_initiated'), 'info');
    assert.equal(getIdentityTone('pending'), 'info');
    assert.equal(getIdentityTone('under_review'), 'lavender');
    assert.equal(getIdentityTone('verified'), 'success');
    assert.equal(getIdentityTone('failed'), 'danger');
    assert.equal(getIdentityTone('manual_review_required'), 'warning');
    assert.equal(getIdentityLabel('failed'), 'Declined');
    assert.equal(Object.keys(IDENTITY_STATUS_META).length, 8);

    assert.equal(getLinkedInTone('not_submitted'), 'neutral');
    assert.equal(getLinkedInTone('pending_review'), 'lavender');
    assert.equal(getLinkedInTone('verified'), 'success');
    assert.equal(getLinkedInTone('rejected'), 'danger');
    assert.equal(getLinkedInTone('action_required'), 'warning');
    assert.equal(getLinkedInLabel('pending_review'), 'Pending review');
    assert.equal(Object.keys(LINKEDIN_STATUS_META).length, 5);
  });

  it('preserves backend verification architecture & LinkedIn validation endpoints', async () => {
    const arch = await jsonReq('/api/verification/architecture');
    assert.equal(arch.status, 200);
    assert.equal(arch.data.identityVerification.storesRawDocumentsInFirestore, false);
    assert.equal(arch.data.linkedinVerification.oauthLoginSupported, false);
    assert.equal(arch.data.linkedinVerification.automatedScrapingEnabled, false);

    const accepted = await jsonReq('/api/verification/linkedin/validate-url', {
      method: 'POST',
      body: {
        profileUrl: 'https://www.linkedin.com/in/ada-lovelace/',
        ownershipConfirmed: true,
        reviewConsentAccepted: true,
      },
    });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.data.valid, true);
    assert.equal(accepted.data.statusOnSubmit, 'pending_review');

    const rejected = await jsonReq('/api/verification/linkedin/validate-url', {
      method: 'POST',
      body: {
        profileUrl: 'https://www.linkedin.com/pub/ada-lovelace',
        ownershipConfirmed: true,
        reviewConsentAccepted: true,
      },
    });
    assert.equal(rejected.status, 400);
  });

  it('preserves admin verification queue and decision validation contract', async () => {
    const login = await jsonReq('/api/v1/auth/preview/login', {
      method: 'POST',
      body: { role: 'admin' },
    });
    assert.equal(login.status, 200);
    const adminToken = login.data.token as string;
    assert.ok(adminToken);

    const queueRes = await jsonReq('/api/v1/admin/verifications', { token: adminToken });
    assert.equal(queueRes.status, 200);
    assert.ok(Array.isArray(queueRes.data.verifications));
    assert.ok(queueRes.data.verifications.length > 0);

    const firstId = queueRes.data.verifications[0].id as string;

    const shortNote = await jsonReq(`/api/v1/admin/verifications/${firstId}/decision`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'action_required', reviewerNotes: 'hi' },
    });
    assert.equal(shortNote.status, 400);

    const validDecision = await jsonReq(`/api/v1/admin/verifications/${firstId}/decision`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'action_required', reviewerNotes: 'Please clarify profile link details.' },
    });
    assert.equal(validDecision.status, 200);
    assert.equal(validDecision.data.verification.status, 'action_required');
  });
});
