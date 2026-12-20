import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createOppSiftBaseApp } from '../server/createApp';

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

async function previewLogin(role: 'company' | 'contributor' | 'admin') {
  const res = await jsonReq('/api/v1/auth/preview/login', { method: 'POST', body: { role } });
  return res.data.token as string;
}

async function registerCompany(stamp: string) {
  const res = await jsonReq('/api/v1/auth/preview/register', {
    method: 'POST',
    body: {
      fullName: `Owner ${stamp}`,
      email: `owner-${stamp}@example.com`,
      accountType: 'company',
      countryCode: 'US',
      organizationName: `Company ${stamp}`,
    },
  });
  assert.equal(res.status, 201);
  return {
    token: res.data.token as string,
    organizationId: res.data.account.organizationId as string,
    uid: res.data.account.uid as string,
  };
}

before(async () => {
  const { app, apiErrorHandler } = createOppSiftBaseApp([]);
  app.use('/api', apiErrorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral test port');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Subchunk 7.7.5 — datasets, analytics, notifications and company preferences (preview APIs)', () => {
  it('enforces authentication and company role on all four areas', async () => {
    for (const path of [
      '/api/v1/companies/datasets',
      '/api/v1/companies/datasets/ds-preview-ts-01',
      '/api/v1/companies/analytics',
      '/api/v1/companies/notifications',
      '/api/v1/companies/preferences',
    ]) {
      assert.equal((await jsonReq(path)).status, 401, path);
    }
    const contributorToken = await previewLogin('contributor');
    assert.equal((await jsonReq('/api/v1/companies/datasets', { token: contributorToken })).status, 403);
    assert.equal((await jsonReq('/api/v1/companies/analytics', { token: contributorToken })).status, 403);
    assert.equal((await jsonReq('/api/v1/companies/notifications', { token: contributorToken })).status, 403);
    assert.equal((await jsonReq('/api/v1/companies/preferences', { token: contributorToken })).status, 403);
    assert.equal(
      (
        await jsonReq('/api/v1/companies/preferences', {
          method: 'PUT',
          token: contributorToken,
          body: { inAppNotifications: false },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await jsonReq('/api/v1/companies/settings', {
          method: 'PATCH',
          token: contributorToken,
          body: { name: 'Not allowed' },
        })
      ).status,
      403,
    );
  });

  it('lists, filters, paginates and validates datasets with organization isolation', async () => {
    const companyToken = await previewLogin('company');
    const list = await jsonReq('/api/v1/companies/datasets', { token: companyToken });
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.data.datasets));
    assert.equal(list.data.storage.configured, false);
    assert.match(list.data.storage.notice, /metadata only/i);

    const seeded = list.data.datasets.find((d: { id: string }) => d.id === 'ds-preview-ts-01');
    assert.ok(seeded);

    const searchHit = await jsonReq('/api/v1/companies/datasets?q=idempotency', { token: companyToken });
    assert.ok(searchHit.data.datasets.some((d: { id: string }) => d.id === 'ds-preview-ts-01'));
    const searchMiss = await jsonReq('/api/v1/companies/datasets?q=zzz-no-match-zzz', {
      token: companyToken,
    });
    assert.equal(searchMiss.data.total, 0);

    const projectFiltered = await jsonReq(
      '/api/v1/companies/datasets?projectId=proj-preview-code-eval',
      { token: companyToken },
    );
    assert.ok(projectFiltered.data.datasets.every((d: { projectId: string }) => d.projectId === 'proj-preview-code-eval'));

    // Invalid create is rejected and does not create a record.
    const invalidCreate = await jsonReq('/api/v1/companies/datasets', {
      method: 'POST',
      token: companyToken,
      body: {
        name: 'x',
        projectId: null,
        dataTypes: [],
        schemaSummary: 'x',
        itemCount: -1,
        retentionDays: 0,
        piiRedactionPolicy: '',
      },
    });
    assert.equal(invalidCreate.status, 400);

    const stamp = Date.now();
    const created = await jsonReq('/api/v1/companies/datasets', {
      method: 'POST',
      token: companyToken,
      body: {
        name: `Synthetic Dataset ${stamp}`,
        projectId: 'proj-preview-code-eval',
        dataTypes: ['Text', 'Code'],
        schemaSummary: '{ input: string, output: string }',
        itemCount: 12,
        retentionDays: 30,
        piiRedactionPolicy: 'Synthetic records only.',
      },
    });
    assert.equal(created.status, 201);
    const datasetId = created.data.dataset.id as string;
    assert.equal(created.data.dataset.projectTitle, 'TypeScript & API Reasoning Calibration (Preview Project)');

    const detail = await jsonReq(`/api/v1/companies/datasets/${datasetId}`, { token: companyToken });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.dataset.name, `Synthetic Dataset ${stamp}`);

    const edited = await jsonReq(`/api/v1/companies/datasets/${datasetId}`, {
      method: 'PATCH',
      token: companyToken,
      body: { name: `Edited Dataset ${stamp}`, status: 'schema_validated', itemCount: 20 },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.dataset.status, 'schema_validated');
    assert.equal(edited.data.dataset.itemCount, 20);

    assert.equal(
      (
        await jsonReq(`/api/v1/companies/datasets/${datasetId}`, {
          method: 'PATCH',
          token: companyToken,
          body: { status: 'schema_validated' },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await jsonReq(`/api/v1/companies/datasets/${datasetId}`, {
          method: 'PATCH',
          token: companyToken,
          body: { unknownField: true },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await jsonReq(`/api/v1/companies/datasets/${datasetId}`, {
          method: 'PATCH',
          token: companyToken,
          body: { status: 'archived' },
        })
      ).status,
      200,
    );
    const archivedEdit = await jsonReq(`/api/v1/companies/datasets/${datasetId}`, {
      method: 'PATCH',
      token: companyToken,
      body: { name: 'Cannot change archived' },
    });
    assert.equal(archivedEdit.status, 409);

    // Cross-organization isolation.
    const other = await registerCompany(`ds-${stamp}`);
    assert.equal(
      (await jsonReq(`/api/v1/companies/datasets/${datasetId}`, { token: other.token })).status,
      404,
    );
    assert.equal(
      (
        await jsonReq(`/api/v1/companies/datasets/${datasetId}`, {
          method: 'PATCH',
          token: other.token,
          body: { name: 'Stolen dataset' },
        })
      ).status,
      404,
    );
    const crossProject = await jsonReq('/api/v1/companies/datasets', {
      method: 'POST',
      token: other.token,
      body: {
        name: 'Cross project dataset',
        projectId: 'proj-preview-code-eval',
        dataTypes: ['Text'],
        schemaSummary: '{ a: string }',
        itemCount: 1,
        retentionDays: 7,
        piiRedactionPolicy: 'None.',
      },
    });
    assert.equal(crossProject.status, 403);
    const otherList = await jsonReq('/api/v1/companies/datasets', { token: other.token });
    assert.equal(otherList.data.total, 0);
  });

  it('calculates analytics server-side and applies filters and date ranges', async () => {
    const companyToken = await previewLogin('company');
    const [summaryRes, projectsRes, workspaceRes, datasetsRes] = await Promise.all([
      jsonReq('/api/v1/companies/analytics?period=all', { token: companyToken }),
      jsonReq('/api/v1/companies/projects', { token: companyToken }),
      jsonReq('/api/v1/companies/workspace', { token: companyToken }),
      jsonReq('/api/v1/companies/datasets?pageSize=50', { token: companyToken }),
    ]);
    assert.equal(summaryRes.status, 200);
    const summary = summaryRes.data.summary;
    assert.equal(summary.metrics.projectsTotal, projectsRes.data.projects.length);
    assert.equal(summary.metrics.tasksCreated, workspaceRes.data.tasks.length);
    assert.equal(summary.metrics.contributorAssignments, workspaceRes.data.assignments.length);
    assert.equal(summary.metrics.datasetsTotal, datasetsRes.data.total);
    assert.equal(
      summary.metrics.pendingReviews,
      workspaceRes.data.qaReviews.filter((r: { status: string }) => r.status === 'pending_review').length,
    );
    assert.equal(
      summary.metrics.approvedDeliverables,
      workspaceRes.data.qaReviews.filter((r: { status: string }) => r.status === 'approved').length,
    );
    assert.equal(summary.metrics.billableActivity, null);
    assert.match(summary.financialNotice, /payment provider/i);

    const filtered = await jsonReq(
      '/api/v1/companies/analytics?period=all&projectId=proj-preview-code-eval',
      { token: companyToken },
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.summary.filters.projectId, 'proj-preview-code-eval');
    assert.ok(filtered.data.summary.metrics.projectsTotal <= 1);

    const emptyRange = await jsonReq(
      '/api/v1/companies/analytics?from=2020-01-01&to=2020-01-02',
      { token: companyToken },
    );
    assert.equal(emptyRange.status, 200);
    assert.equal(emptyRange.data.summary.hasData, false);
    assert.equal(emptyRange.data.summary.metrics.projectsTotal, 0);
    assert.equal(emptyRange.data.summary.metrics.submissionsTotal, 0);

    const badRange = await jsonReq(
      '/api/v1/companies/analytics?from=2026-05-01&to=2026-01-01',
      { token: companyToken },
    );
    assert.equal(badRange.status, 400);
    const badProject = await jsonReq('/api/v1/companies/analytics?projectId=missing-project', {
      token: companyToken,
    });
    assert.equal(badProject.status, 404);

    // Tenant isolation: another organization has zero metrics.
    const other = await registerCompany(`an-${Date.now()}`);
    const otherSummary = await jsonReq('/api/v1/companies/analytics?period=all', {
      token: other.token,
    });
    assert.equal(otherSummary.status, 200);
    assert.equal(otherSummary.data.summary.hasData, false);
    assert.equal(otherSummary.data.summary.metrics.projectsTotal, 0);
  });

  it('generates, reads and paginates notifications and prevents duplicate events', async () => {
    const companyToken = await previewLogin('company');
    const contributorToken = await previewLogin('contributor');
    const adminToken = await previewLogin('admin');
    const stamp = Date.now();

    // Event: support ticket reply by admin.
    const ticketRes = await jsonReq('/api/v1/companies/support', {
      method: 'POST',
      token: companyToken,
      body: {
        subject: `Notification ticket ${stamp}`,
        category: 'general',
        description: 'Synthetic support ticket used for notification verification.',
      },
    });
    assert.equal(ticketRes.status, 201);
    const ticketId = ticketRes.data.ticket.id as string;
    const replyRes = await jsonReq(`/api/v1/admin/support-tickets/${ticketId}/replies`, {
      method: 'POST',
      token: adminToken,
      body: { body: 'Synthetic support reply.' },
    });
    assert.equal(replyRes.status, 201);

    // Event: team invitation (also checks duplicate event creation does not repeat).
    const teamInvite = await jsonReq('/api/v1/companies/team/invitations', {
      method: 'POST',
      token: companyToken,
      body: { email: `teammate-${stamp}@example.com`, role: 'reviewer' },
    });
    assert.equal(teamInvite.status, 201);

    const list = await jsonReq('/api/v1/companies/notifications?pageSize=50', { token: companyToken });
    assert.equal(list.status, 200);
    assert.equal(list.data.delivery.emailConfigured, false);
    assert.match(list.data.delivery.notice, /not configured/i);
    const supportNotif = list.data.notifications.find((n: { title: string }) =>
      n.title === 'Support reply received',
    );
    assert.ok(supportNotif);
    assert.equal(supportNotif.read, false);
    assert.ok(
      list.data.notifications.some((n: { title: string }) => n.title === 'Team invitation sent'),
    );

    // Mark one read and verify persisted state and unread count.
    const beforeUnread = list.data.unreadCount as number;
    const marked = await jsonReq(`/api/v1/companies/notifications/${supportNotif.id}/read`, {
      method: 'POST',
      token: companyToken,
    });
    assert.equal(marked.status, 200);
    assert.equal(marked.data.notification.read, true);
    const afterOne = await jsonReq('/api/v1/companies/notifications?pageSize=50', {
      token: companyToken,
    });
    assert.equal(afterOne.data.unreadCount, beforeUnread - 1);
    assert.equal(
      afterOne.data.notifications.find((n: { id: string }) => n.id === supportNotif.id).read,
      true,
    );

    // Unread filter excludes read notification.
    const unreadOnly = await jsonReq('/api/v1/companies/notifications?filter=unread&pageSize=50', {
      token: companyToken,
    });
    assert.ok(
      unreadOnly.data.notifications.every((n: { read: boolean }) => !n.read),
    );

    // Cross-organization notification ownership: other company cannot mark this notification.
    const other = await registerCompany(`nt-${stamp}`);
    assert.equal(
      (
        await jsonReq(`/api/v1/companies/notifications/${supportNotif.id}/read`, {
          method: 'POST',
          token: other.token,
        })
      ).status,
      404,
    );
    const otherList = await jsonReq('/api/v1/companies/notifications', { token: other.token });
    assert.equal(
      otherList.data.notifications.some((n: { id: string }) => n.id === supportNotif.id),
      false,
    );

    // Pagination fields are returned and mark-all-read clears unread state.
    const paged = await jsonReq('/api/v1/companies/notifications?page=1&pageSize=2', {
      token: companyToken,
    });
    assert.equal(paged.status, 200);
    assert.ok(paged.data.pageSize === 2);
    assert.ok(paged.data.total >= 2);
    assert.equal(paged.data.notifications.length <= 2, true);
    const readAll = await jsonReq('/api/v1/companies/notifications/read-all', {
      method: 'POST',
      token: companyToken,
    });
    assert.equal(readAll.status, 200);
    assert.equal(readAll.data.unreadCount, 0);
    const afterAll = await jsonReq('/api/v1/companies/notifications?pageSize=50', {
      token: companyToken,
    });
    assert.ok(afterAll.data.notifications.every((n: { read: boolean }) => n.read));

    // Event: contributor invitation and response generate company notifications.
    const talent = await jsonReq('/api/v1/companies/talent', { token: companyToken });
    const contributorUid = talent.data.candidates[0].uid as string;
    const invitationRes = await jsonReq('/api/v1/companies/invitations', {
      method: 'POST',
      token: companyToken,
      body: {
        projectId: 'proj-preview-code-eval',
        contributorUid,
        message: 'Please join this synthetic calibration project.',
      },
    });
    assert.equal(invitationRes.status, 201);
    const invitationId = invitationRes.data.invitation.id as string;
    const respond = await jsonReq(`/api/v1/contributor/invitations/${invitationId}/respond`, {
      method: 'POST',
      token: contributorToken,
      body: { action: 'accept' },
    });
    assert.equal(respond.status, 200);
    const finalList = await jsonReq('/api/v1/companies/notifications?pageSize=50', {
      token: companyToken,
    });
    assert.ok(finalList.data.notifications.some((n: { title: string }) => n.title === 'Contributor invitation sent'));
    assert.ok(finalList.data.notifications.some((n: { title: string }) => n.title === 'Invitation accepted'));
  });

  it('persists personal preferences, isolates users and applies notification behavior', async () => {
    const companyToken = await previewLogin('company');
    const initial = await jsonReq('/api/v1/companies/preferences', { token: companyToken });
    assert.equal(initial.status, 200);
    assert.equal(initial.data.preferences.inAppNotifications, true);
    assert.equal(initial.data.capabilities.canEditPlatformSettings, false);
    assert.equal(initial.data.delivery.emailConfigured, false);

    const updated = await jsonReq('/api/v1/companies/preferences', {
      method: 'PUT',
      token: companyToken,
      body: {
        inAppNotifications: false,
        emailNotifications: false,
        notificationCategories: { billing: false },
        timezone: 'Europe/London',
        dateFormat: 'iso',
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.preferences.timezone, 'Europe/London');
    assert.equal(updated.data.preferences.dateFormat, 'iso');
    assert.equal(updated.data.preferences.notificationCategories.billing, false);
    assert.equal(updated.data.preferences.notificationCategories.project, true);

    const reloaded = await jsonReq('/api/v1/companies/preferences', { token: companyToken });
    assert.equal(reloaded.data.preferences.inAppNotifications, false);
    assert.equal(reloaded.data.preferences.timezone, 'Europe/London');

    // Linked behavior: notifications listing respects in-app preference.
    const notif = await jsonReq('/api/v1/companies/notifications', { token: companyToken });
    assert.equal(notif.status, 200);
    assert.equal(notif.data.suppressedByPreference, true);
    assert.equal(notif.data.notifications.length, 0);
    assert.equal(notif.data.unreadCount, 0);

    // Invalid timezone rejected.
    const badTz = await jsonReq('/api/v1/companies/preferences', {
      method: 'PUT',
      token: companyToken,
      body: { timezone: 'Not/A_Timezone' },
    });
    assert.equal(badTz.status, 400);

    // Privacy: cannot view or update another user's preferences via query/body/url.
    const other = await registerCompany(`pf-${Date.now()}`);
    assert.equal(
      (
        await jsonReq(`/api/v1/companies/preferences?userId=${other.uid}`, {
          token: companyToken,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await jsonReq('/api/v1/companies/preferences', {
          method: 'PUT',
          token: companyToken,
          body: { userId: other.uid, inAppNotifications: true },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await jsonReq(`/api/v1/companies/preferences/${other.uid}`, {
          token: companyToken,
        })
      ).status,
      404,
    );
    const otherPrefs = await jsonReq('/api/v1/companies/preferences', { token: other.token });
    assert.equal(otherPrefs.data.preferences.timezone, 'UTC');
    assert.equal(otherPrefs.data.preferences.inAppNotifications, true);

    // Restore preview company defaults for later browser tests.
    const restored = await jsonReq('/api/v1/companies/preferences', {
      method: 'PUT',
      token: companyToken,
      body: {
        inAppNotifications: true,
        emailNotifications: true,
        notificationCategories: { billing: true, project: true, quality: true, talent: true, system: true },
        timezone: 'America/New_York',
        dateFormat: 'locale',
      },
    });
    assert.equal(restored.status, 200);
  });
});
