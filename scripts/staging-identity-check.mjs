// Staging verification smoke test with synthetic Supabase users. No real identity data.
import fs from 'node:fs';

const SUPABASE_URL = process.env.SUPABASE_URL;
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const BASE = process.env.STAGING_BASE_URL || 'https://oppsift-staging.brianm-haustin.workers.dev';

if (!SUPABASE_URL || !PUBLISHABLE || !SECRET) {
  console.error('Missing Supabase env values.');
  process.exit(2);
}

const createdUserIds = [];
let passed = 0;
function check(name, condition, detail = '') {
  if (!condition) {
    console.error(`FAIL ${name}${detail ? ` :: ${detail}` : ''}`);
    process.exitCode = 1;
    throw new Error(`Check failed: ${name}`);
  }
  passed += 1;
  console.log(`PASS ${name}`);
}

async function createUser(tag) {
  const email = `synthetic-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.invalid`;
  const password = `Syn-${Math.random().toString(36).slice(2, 12)}-9aA!`;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SECRET,
      Authorization: `Bearer ${SECRET}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: `Synthetic ${tag}` } }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`createUser failed ${res.status}: ${JSON.stringify(data)}`);
  createdUserIds.push(data.id);
  const tokenRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(`signIn failed ${tokenRes.status}: ${JSON.stringify(tokenData)}`);
  return { id: data.id, email, token: tokenData.access_token };
}

async function cleanup() {
  for (const id of createdUserIds) {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
        method: 'DELETE',
        headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` },
      });
    } catch {
      // best effort cleanup
    }
  }
}

async function api(path, token, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

try {
  const health = await api('/api/health', null);
  check('health 200 with identity evidence configured', health.status === 200 && health.data?.identityEvidenceConfigured === true, JSON.stringify(health.data));

  const userA = await createUser('a');
  const userB = await createUser('b');
  const tokenA = userA.token;
  const tokenB = userB.token;

  const meA = await api('/api/v1/auth/me', tokenA);
  check('synthetic contributor auth/me', meA.status === 200 && meA.data?.account?.role === 'contributor', JSON.stringify(meA.data));
  const meB = await api('/api/v1/auth/me', tokenB);
  check('second synthetic contributor auth/me', meB.status === 200);

  const unauth = await api('/api/v1/contributor/verification/identity/case', null);
  check('unauthenticated case request rejected without data', [401, 403, 404].includes(unauth.status) && !unauth.data?.case, String(unauth.status));

  const png = fs.readFileSync('e2e/fixtures/synthetic-id-photo.png').toString('base64');
  const consentRef = `staging-consent-${Date.now()}`;
  const created = await api('/api/v1/contributor/verification/identity/case', tokenA, {
    method: 'POST',
    body: { countryCode: 'GB', documentType: 'national_id', consentReference: consentRef },
  });
  const caseId = created.data?.case?.id;
  check('create identity case', (created.status === 201 || created.status === 200) && created.data?.ok === true && Boolean(caseId), JSON.stringify(created.data));
  check('consent reference persisted', created.data.case.consentReference === consentRef);

  const resumed = await api('/api/v1/contributor/verification/identity/case', tokenA, {
    method: 'POST',
    body: { countryCode: 'GB', documentType: 'national_id', consentReference: consentRef },
  });
  check('re-open resumes same case without duplicate', resumed.data?.case?.id === caseId && resumed.data?.resumed === true, JSON.stringify(resumed.data));

  const extracted = await api(`/api/v1/contributor/verification/identity/case/${caseId}/extracted`, tokenA, {
    method: 'POST',
    body: {
      extracted: { givenNames: 'Synthetic', surname: 'Tester', documentNumber: 'SYN123456', dateOfBirth: '1990-01-01', expiryDate: '2035-01-01', issuingCountry: 'GB' },
      corrected: { givenNames: 'Synthetic', surname: 'Tester', documentNumber: 'SYN123456', dateOfBirth: '1990-01-01', expiryDate: '2035-01-01', issuingCountry: 'GB' },
    },
  });
  check('submit extracted information', extracted.status === 200 && extracted.data?.case?.status === 'data_extracted', JSON.stringify(extracted.data));

  const frontUpload = await api(`/api/v1/contributor/verification/identity/case/${caseId}/evidence`, tokenA, {
    method: 'POST',
    body: { side: 'front', filename: 'synthetic-front.png', contentType: 'image/png', dataBase64: png },
  });
  check('upload encrypted front evidence', frontUpload.status === 201 && frontUpload.data?.record?.encryption_status === 'aes256gcm', JSON.stringify(frontUpload.data));
  const backUpload = await api(`/api/v1/contributor/verification/identity/case/${caseId}/evidence`, tokenA, {
    method: 'POST',
    body: { side: 'back', filename: 'synthetic-back.png', contentType: 'image/png', dataBase64: png },
  });
  check('upload encrypted back evidence', backUpload.status === 201 && backUpload.data?.record?.encryption_status === 'aes256gcm');

  const evidenceA = await api(`/api/v1/contributor/verification/identity/case/${caseId}/evidence`, tokenA);
  check('list own evidence metadata (no object paths)', evidenceA.status === 200 && evidenceA.data?.records?.length === 2 && evidenceA.data?.encryptionAvailable === true, JSON.stringify(evidenceA.data));
  check('evidence metadata excludes storage path or decrypted data', !('object_path' in (evidenceA.data.records[0] || {})) && !('dataBase64' in (evidenceA.data.records[0] || {})));

  const evidenceB = await api(`/api/v1/contributor/verification/identity/case/${caseId}/evidence`, tokenB);
  check('second contributor cannot list another contributor evidence', evidenceB.status === 404 || evidenceB.status === 403, `${evidenceB.status} ${JSON.stringify(evidenceB.data)}`);

  const uploadB = await api(`/api/v1/contributor/verification/identity/case/${caseId}/evidence`, tokenB, {
    method: 'POST',
    body: { side: 'front', filename: 'synthetic-front.png', contentType: 'image/png', dataBase64: png },
  });
  check('second contributor cannot upload evidence to another case', uploadB.status === 404 || uploadB.status === 403, String(uploadB.status));

  const linkedin = await api('/api/v1/contributor/verification/linkedin', tokenA, {
    method: 'POST',
    body: { profileUrl: 'https://www.linkedin.com/in/synthetic-verification-check', ownershipConfirmed: true, reviewConsentAccepted: true },
  });
  check('LinkedIn submission is pending review', [200, 201].includes(linkedin.status) && linkedin.data?.verification?.status === 'pending_review', JSON.stringify(linkedin.data));
  const afterLinkedIn = await api('/api/v1/contributor/verification/identity/case', tokenA);
  check('LinkedIn submission does not change identity status', afterLinkedIn.data?.case?.status === 'data_extracted', JSON.stringify(afterLinkedIn.data));

  const adminDenied = await api('/api/v1/admin/identity/cases', tokenA);
  check('contributor cannot access admin identity queue', adminDenied.status === 403, String(adminDenied.status));
  const badToken = await api('/api/v1/contributor/verification/identity/case', 'invalid-token-value');
  check('invalid bearer token rejected', badToken.status === 401, String(badToken.status));

  const deleted = await api('/api/v1/contributor/verification/identity/delete', tokenA, { method: 'POST', body: {} });
  check('delete identity data returns receipt', deleted.status === 200 && Boolean(deleted.data?.receiptReference) && Array.isArray(deleted.data?.categories), JSON.stringify(deleted.data));
  const afterDeleteEvidence = await api(`/api/v1/contributor/verification/identity/case/${caseId}/evidence`, tokenA);
  check('deleted evidence cannot be listed or retrieved', afterDeleteEvidence.status === 200 && afterDeleteEvidence.data?.records?.length === 0, JSON.stringify(afterDeleteEvidence.data));
  const afterDeleteCase = await api('/api/v1/contributor/verification/identity/case', tokenA);
  check('identity fields cleared after deletion', afterDeleteCase.status === 200 && Object.keys(afterDeleteCase.data?.case?.extractedFields || {}).length === 0 && Object.keys(afterDeleteCase.data?.case?.correctedFields || {}).length === 0, JSON.stringify(afterDeleteCase.data));
  const receipts = await api('/api/v1/contributor/verification/identity/deletions', tokenA);
  const receiptRow = (receipts.data?.receipts || []).find((r) => r.receipt_reference === deleted.data.receiptReference);
  check('deletion receipt is completed and truthful', Boolean(receiptRow) && receiptRow.status === 'completed' && Boolean(receiptRow.completed_at), JSON.stringify(receiptRow));
  const meAfter = await api('/api/v1/auth/me', tokenA);
  check('contributor account remains after identity deletion', meAfter.status === 200 && meAfter.data?.account?.role === 'contributor', String(meAfter.status));

  console.log(`\nStaging identity API checks passed: ${passed}`);
} finally {
  await cleanup();
}
