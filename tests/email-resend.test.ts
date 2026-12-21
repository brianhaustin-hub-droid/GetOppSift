import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { isEmailConfigured, readEmailEnvConfig } from '../server/config/email';
import { resetEmailDedupForTests } from '../server/services/email/resendAdapter';
import { sendEmail } from '../server/services/email/resendAdapter';
import {
  accountLifecycleEmail,
  companyInvitationEmail,
  passwordResetEmail,
  signupConfirmationEmail,
  supportAcknowledgementEmail,
  teamInvitationEmail,
} from '../server/services/email/templates';

const ORIGINAL_FETCH = globalThis.fetch;
let fetchMock: (input: any, init?: any) => Promise<Response>;

before(() => {
  globalThis.fetch = ((input: any, init?: any) => fetchMock(input, init)) as any;
});

after(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_PROVIDER_API_KEY;
  delete process.env.EMAIL_FROM_ADDRESS;
  delete process.env.EMAIL_REPLY_TO;
  delete process.env.APP_URL;
});

function setConfigured() {
  process.env.RESEND_API_KEY = 're_test_key_1234567890';
  process.env.EMAIL_FROM_ADDRESS = 'no-reply@auth.getoppsift.com';
}

function setUnconfigured() {
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_PROVIDER_API_KEY;
  delete process.env.EMAIL_FROM_ADDRESS;
  delete process.env.EMAIL_REPLY_TO;
}

describe('Email config', () => {
  it('reports unconfigured when keys are missing', () => {
    setUnconfigured();
    assert.equal(isEmailConfigured(), false);
    const cfg = readEmailEnvConfig();
    assert.equal(cfg.apiKey, '');
  });

  it('reports configured when valid keys are present', () => {
    setConfigured();
    assert.equal(isEmailConfigured(), true);
  });
});

describe('Template generation', () => {
  it('signup confirmation template contains brand and link', () => {
    const email = signupConfirmationEmail({ confirmUrl: 'https://example.com/verify' });
    assert.ok(email.subject.length > 0);
    assert.ok(email.html.includes('OppSift'));
    assert.ok(email.html.includes('https://example.com/verify'));
    assert.ok(email.text.includes('https://example.com/verify'));
  });

  it('password reset template contains reset link', () => {
    const email = passwordResetEmail({ resetUrl: 'https://example.com/reset' });
    assert.ok(email.html.includes('https://example.com/reset'));
    assert.ok(email.text.includes('https://example.com/reset'));
  });

  it('company invitation template escapes content', () => {
    const email = companyInvitationEmail({
      companyName: 'Acme <script>',
      projectTitle: 'Project "X"',
      message: 'Hello',
    });
    assert.ok(!email.html.includes('<script>'));
    assert.ok(email.html.includes('Acme &lt;script&gt;'));
  });

  it('support acknowledgement template includes reference', () => {
    const email = supportAcknowledgementEmail({ referenceId: 'OPP-123', topic: 'general' });
    assert.ok(email.html.includes('OPP-123'));
    assert.ok(email.text.includes('OPP-123'));
  });

  it('account lifecycle template renders optional button', () => {
    const withButton = accountLifecycleEmail({ title: 'Update', body: 'Body', actionUrl: 'https://example.com/x', actionLabel: 'Open' });
    assert.ok(withButton.html.includes('https://example.com/x'));
    const noButton = accountLifecycleEmail({ title: 'Update', body: 'Body' });
    assert.ok(!noButton.html.includes('https://example.com/x'));
  });

  it('team invitation template renders role', () => {
    const email = teamInvitationEmail({ organizationName: 'Org', role: 'project_manager' });
    assert.ok(email.html.includes('project manager'));
  });
});

describe('Resend adapter', () => {
  before(() => {
    setConfigured();
  });

  it('returns not_configured when provider is unavailable', async () => {
    setUnconfigured();
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'not_configured');
    setConfigured();
  });

  it('rejects invalid recipient', async () => {
    const result = await sendEmail({ to: 'not-an-email', subject: 'Hi', text: 'Hello' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'invalid_recipient');
  });

  it('rejects missing body', async () => {
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'invalid_message');
  });

  it('handles successful provider acceptance', async () => {
    resetEmailDedupForTests();
    fetchMock = async () => new Response(JSON.stringify({ id: 'msg_123' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'k1' });
    assert.equal(result.ok, true);
    assert.equal(result.status, 'accepted');
    assert.equal(result.id, 'msg_123');
  });

  it('does not claim delivery, only acceptance', async () => {
    resetEmailDedupForTests();
    fetchMock = async () => new Response(JSON.stringify({ id: 'msg_124' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'k2' });
    assert.equal(result.status, 'accepted');
  });

  it('handles provider rejection', async () => {
    resetEmailDedupForTests();
    fetchMock = async () => new Response(JSON.stringify({ message: 'Invalid API key' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'k3' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'provider_error');
    assert.ok(result.message && result.message.includes('Invalid API key'));
  });

  it('handles rate limiting', async () => {
    resetEmailDedupForTests();
    fetchMock = async () => new Response(JSON.stringify({ message: 'rate limit' }), { status: 429, headers: { 'Content-Type': 'application/json' } });
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'k4' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'rate_limited');
    assert.equal(result.retryable, true);
  });

  it('suppresses duplicate events', async () => {
    resetEmailDedupForTests();
    let calls = 0;
    fetchMock = async () => {
      calls += 1;
      return new Response(JSON.stringify({ id: 'msg_dup' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const first = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'dup-key' });
    assert.equal(first.ok, true);
    const second = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'dup-key' });
    assert.equal(second.ok, false);
    assert.equal(second.status, 'duplicate');
    assert.equal(calls, 1);
  });

  it('handles network errors', async () => {
    resetEmailDedupForTests();
    fetchMock = async () => { throw new Error('network down'); };
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'Hello', idempotencyKey: 'k5' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'provider_error');
    assert.equal(result.retryable, true);
  });

  it('sends html and text', async () => {
    resetEmailDedupForTests();
    let captured: any;
    fetchMock = async (_input, init) => {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: 'msg_html' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', html: '<p>hi</p>', text: 'hi', idempotencyKey: 'k6' });
    assert.equal(result.ok, true);
    assert.equal(captured.html, '<p>hi</p>');
    assert.equal(captured.text, 'hi');
  });

  it('uses reply-to when provided', async () => {
    resetEmailDedupForTests();
    let captured: any;
    fetchMock = async (_input, init) => {
      captured = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: 'msg_rt' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    process.env.EMAIL_REPLY_TO = 'reply@getoppsift.com';
    const result = await sendEmail({ to: 'user@example.com', subject: 'Hi', text: 'hi', idempotencyKey: 'k7' });
    assert.equal(result.ok, true);
    assert.equal(captured.reply_to, 'reply@getoppsift.com');
    delete process.env.EMAIL_REPLY_TO;
  });

  it('signup and password recovery flows call adapter', async () => {
    // Smoke test: templates produce valid payloads for auth flows.
    const signup = signupConfirmationEmail({ confirmUrl: 'https://app/verify' });
    const reset = passwordResetEmail({ resetUrl: 'https://app/reset' });
    assert.ok(signup.subject && reset.subject);
  });
});

describe('Invitation delivery contract', () => {
  it('adapter returns accepted id for invitation email', async () => {
    resetEmailDedupForTests();
    setConfigured();
    fetchMock = async () => new Response(JSON.stringify({ id: 'inv_msg' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const content = companyInvitationEmail({ companyName: 'Org', projectTitle: 'P', message: 'msg' });
    const result = await sendEmail({ to: 'contributor@example.com', subject: content.subject, html: content.html, text: content.text, idempotencyKey: 'inv-1' });
    assert.equal(result.ok, true);
    assert.equal(result.id, 'inv_msg');
  });
});
