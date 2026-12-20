import { test, expect } from '@playwright/test';

async function login(request: import('@playwright/test').APIRequestContext, role: 'admin' | 'contributor' | 'company') {
  const res = await request.post('/api/v1/auth/preview/login', { data: { role } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.token as string;
}

test.describe('admin assessment grading API security', () => {
  test('unauthenticated grading queue is rejected', async ({ request }) => {
    const res = await request.get('/api/v1/admin/assessment-attempts');
    expect(res.status()).toBe(401);
  });

  test('contributor cannot access admin grading queue', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.get('/api/v1/admin/assessment-attempts', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('company cannot access admin grading queue', async ({ request }) => {
    const token = await login(request, 'company');
    const res = await request.get('/api/v1/admin/assessment-attempts', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('admin can grade with a valid score', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.patch('/api/v1/admin/assessment-attempts/att-prev-1/grade', {
      headers: { authorization: `Bearer ${token}` },
      data: { status: 'passed', score: 90, feedback: 'API security test feedback.' },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.result.status).toBe('passed');
  });

  test('invalid score above maximum is rejected', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.patch('/api/v1/admin/assessment-attempts/att-prev-1/grade', {
      headers: { authorization: `Bearer ${token}` },
      data: { status: 'passed', score: 150, feedback: 'Invalid score.' },
    });
    expect(res.status()).toBe(400);
  });

  test('invalid score below minimum is rejected', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.patch('/api/v1/admin/assessment-attempts/att-prev-1/grade', {
      headers: { authorization: `Bearer ${token}` },
      data: { status: 'passed', score: -5, feedback: 'Invalid score.' },
    });
    expect(res.status()).toBe(400);
  });

  test('grading preserves original submitted answers', async ({ request }) => {
    const token = await login(request, 'admin');
    const res = await request.get('/api/v1/admin/assessment-attempts/att-prev-1', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.attempt.answers['qb-prev-1'].textResponse).toBe('Preview answer for grading queue.');
  });

  test('contributor cannot grade via direct API call', async ({ request }) => {
    const token = await login(request, 'contributor');
    const res = await request.patch('/api/v1/admin/assessment-attempts/att-prev-1/grade', {
      headers: { authorization: `Bearer ${token}` },
      data: { status: 'passed', score: 100, feedback: 'Unauthorized attempt.' },
    });
    expect(res.status()).toBe(403);
  });
});
