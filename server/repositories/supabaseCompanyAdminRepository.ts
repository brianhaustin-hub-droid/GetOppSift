import crypto from 'node:crypto';
import type { CompanyTaskBatch, CompanyTeamInvitation, CompanyTeamRole, OrganizationMember } from '../../src/types/platformExtended';
import type { Opportunity } from '../../src/types/opportunity';
import type { SupportTicket } from '../../src/types/contributorPlatform';
import {
  adminClient,
  createOrganizationNotification,
  getOrganizationBundle,
  getProjectById,
  listAdminAssessments,
  listSupportTickets,
  mapMembership,
  mapOpportunityRow,
  mapOrganization,
  mapProjectRow,
  mapTeamInvitation,
  opportunityToRow,
  writeAudit,
} from './supabasePlatformRepository';
import { IS_PROD, getTrustedPlatformOwners } from '../env';
import { applyAuditedMutation } from './auditedMutation';

type Row = Record<string, any>;

function iso(value: unknown): string {
  return value ? new Date(String(value)).toISOString() : new Date().toISOString();
}

function fail(message: string, status = 400, code = 'validation_error') {
  return Object.assign(new Error(message), { status, code });
}

function mapSupportTicket(r: Row): SupportTicket & { organizationId?: string | null; requesterScope?: string } {
  return {
    id: String(r.id),
    referenceNumber: String(r.reference_number),
    subject: String(r.subject),
    category: String(r.category || 'general') as SupportTicket['category'],
    description: String(r.description || ''),
    status: String(r.status) as SupportTicket['status'],
    attachmentNames: Array.isArray(r.attachment_names) ? r.attachment_names.map(String) : [],
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    responses: Array.isArray(r.responses) ? (r.responses as SupportTicket['responses']) : [],
    organizationId: r.organization_id ? String(r.organization_id) : null,
    requesterScope: String(r.requester_scope || 'contributor'),
  };
}

function mapBatch(b: Row): CompanyTaskBatch {
  return {
    id: String(b.id),
    projectId: String(b.project_id),
    title: String(b.title),
    totalItems: Number(b.total_items || 0),
    completedItems: Number(b.completed_items || 0),
    inReviewItems: Number(b.in_review_items || 0),
    status: String(b.status) as CompanyTaskBatch['status'],
    createdAt: iso(b.created_at),
  };
}

// ---------------------------------------------------------------------------
// Company project task authoring
// ---------------------------------------------------------------------------

async function assertProjectInOrg(orgId: string, projectId: string) {
  const project = await getProjectById(projectId);
  if (!project) throw fail('Project not found.', 404, 'not_found');
  if (project.organizationId !== orgId) throw fail('Cannot access a project owned by another organization.', 403, 'forbidden_tenant');
  return project;
}

export async function createTaskBatch(orgId: string, uid: string, input: Record<string, unknown>): Promise<CompanyTaskBatch> {
  const project = await assertProjectInOrg(orgId, String(input.projectId));
  const total = Number(input.totalItems ?? 0);
  const { data, error } = await adminClient()
    .from('task_batches')
    .insert({ project_id: project.id, title: input.title, total_items: total, completed_items: 0, in_review_items: 0, status: 'draft' })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_task_batch_created', targetType: 'task_batch', targetId: String(data.id), summary: `Created task batch "${input.title}" for project "${project.title}"` });
  return mapBatch(data);
}

export async function updateTaskBatch(orgId: string, batchId: string, uid: string, patch: Record<string, unknown>): Promise<CompanyTaskBatch> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('task_batches').select('*').eq('id', batchId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Task batch not found.', 404, 'not_found');
  const project = await assertProjectInOrg(orgId, String(existing.project_id));
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) {
    if (String(patch.title).trim().length < 3) throw fail('Batch title is too short.', 400, 'validation_error');
    update.title = String(patch.title).trim().slice(0, 160);
  }
  if (patch.totalItems !== undefined) update.total_items = Number(patch.totalItems);
  if (patch.status !== undefined) {
    const next = String(patch.status);
    const current = String(existing.status);
    const allowed: Record<string, string[]> = { draft: ['open'], open: ['in_review', 'completed'], in_review: ['completed', 'open'], completed: [] };
    if (!allowed[current]?.includes(next)) throw fail(`Invalid task batch transition ${current} -> ${next}.`, 409, 'invalid_transition');
    update.status = next;
  }
  const { data, error: ue } = await admin.from('task_batches').update(update).eq('id', batchId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_task_batch_updated', targetType: 'task_batch', targetId: batchId, summary: `Updated task batch "${data.title}" for project "${project.title}"` });
  return mapBatch(data);
}

export function mapTask(row: Row) {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    batchId: row.batch_id ? String(row.batch_id) : null,
    title: String(row.title),
    format: String(row.format || 'ai_response_evaluation'),
    instructions: Array.isArray(row.instructions) ? row.instructions : [],
    requiredSkills: Array.isArray(row.required_skills) ? row.required_skills.map(String) : [],
    compensationModel: String(row.compensation_model || 'task_based'),
    compensationRate: row.compensation_rate === null || row.compensation_rate === undefined ? null : Number(row.compensation_rate),
    currency: String(row.currency || 'USD'),
    qualityCriteria: Array.isArray(row.quality_criteria) ? row.quality_criteria.map(String) : [],
    estimatedMinutes: row.estimated_minutes === null || row.estimated_minutes === undefined ? null : Number(row.estimated_minutes),
    deadlineAt: row.deadline_at ? iso(row.deadline_at) : null,
    status: String(row.status || 'draft'),
    publishedAt: row.published_at ? iso(row.published_at) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function listOrganizationTasks(orgId: string, projectId?: string) {
  const admin = adminClient();
  const { data: projects } = await admin.from('company_projects').select('id').eq('organization_id', orgId);
  const projectIds = ((projects || []) as Row[]).map((p) => String(p.id));
  if (projectIds.length === 0) return [];
  let query = admin.from('tasks').select('*').in('project_id', projectIds).order('created_at', { ascending: false });
  if (projectId) {
    if (!projectIds.includes(projectId)) throw fail('Project not found in this organization.', 403, 'forbidden_tenant');
    query = query.eq('project_id', projectId);
  }
  const { data, error } = await query;
  if (error) throw error;
  return ((data || []) as Row[]).map(mapTask);
}

export async function createTask(orgId: string, uid: string, input: Record<string, unknown>) {
  const admin = adminClient();
  const project = await assertProjectInOrg(orgId, String(input.projectId));
  let batchId: string | null = input.batchId ? String(input.batchId) : null;
  if (batchId) {
    const { data: batch } = await admin.from('task_batches').select('id,project_id').eq('id', batchId).maybeSingle<Row>();
    if (!batch || String(batch.project_id) !== project.id) throw fail('Task batch does not belong to this project.', 400, 'invalid_batch');
  } else {
    const { data: batch } = await admin.from('task_batches').select('id').eq('project_id', project.id).order('created_at').limit(1).maybeSingle<Row>();
    batchId = batch ? String(batch.id) : null;
  }
  const { data, error } = await admin
    .from('tasks')
    .insert({
      project_id: project.id,
      batch_id: batchId,
      title: input.title,
      format: input.format || 'ai_response_evaluation',
      instructions: input.instructions || [],
      required_skills: input.requiredSkills || [],
      compensation_model: input.compensationModel || project.compensationModel,
      compensation_rate: input.compensationRate ?? project.rateAmount ?? null,
      currency: input.currency || project.currency || 'USD',
      quality_criteria: input.qualityCriteria || [],
      estimated_minutes: input.estimatedMinutes ?? null,
      deadline_at: input.deadlineAt || null,
      submission_expectations: input.submissionExpectations || [],
      supporting_material: input.supportingMaterial || [],
      status: 'draft',
      created_by: uid,
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_task_created', targetType: 'task', targetId: String(data.id), summary: `Created draft task "${input.title}" for project "${project.title}"` });
  return mapTask(data);
}

export async function updateTask(orgId: string, taskId: string, uid: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('tasks').select('*').eq('id', taskId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Task not found.', 404, 'not_found');
  const project = await assertProjectInOrg(orgId, String(existing.project_id));
  const update: Row = { updated_at: new Date().toISOString() };
  if (existing.status === 'archived') throw fail('Archived tasks cannot be edited.', 409, 'invalid_transition');
  if (patch.title !== undefined) {
    if (String(patch.title).trim().length < 3) throw fail('Task title is too short.', 400, 'validation_error');
    update.title = String(patch.title).trim().slice(0, 180);
  }
  if (patch.instructions !== undefined) update.instructions = patch.instructions;
  if (patch.requiredSkills !== undefined) update.required_skills = patch.requiredSkills;
  if (patch.qualityCriteria !== undefined) update.quality_criteria = patch.qualityCriteria;
  if (patch.estimatedMinutes !== undefined) update.estimated_minutes = patch.estimatedMinutes;
  if (patch.compensationRate !== undefined) update.compensation_rate = patch.compensationRate;
  if (patch.currency !== undefined) update.currency = patch.currency;
  if (patch.status !== undefined) {
    const next = String(patch.status);
    const current = String(existing.status);
    const allowed: Record<string, string[]> = { draft: ['published', 'archived'], published: ['archived'], archived: [] };
    if (!allowed[current]?.includes(next)) throw fail(`Invalid task transition ${current} -> ${next}.`, 409, 'invalid_transition');
    update.status = next;
    if (next === 'published') update.published_at = new Date().toISOString();
  }
  const { data, error: ue } = await admin.from('tasks').update(update).eq('id', taskId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_task_updated', targetType: 'task', targetId: taskId, summary: `Updated task "${data.title}" for project "${project.title}" (status=${data.status})` });
  if (patch.status !== undefined && String(patch.status) !== String(existing.status)) {
    await createOrganizationNotification(orgId, {
      category: 'project',
      title: `Task ${String(data.status)}`,
      body: `Task "${String(data.title)}" is now ${String(data.status)}.`,
      href: '/company/tasks',
      eventKey: `task-status:${taskId}:${String(data.status)}:${String(data.updated_at)}`,
    });
  }
  return mapTask(data);
}

export async function assignTask(orgId: string, taskId: string, uid: string, contributorId: string) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('tasks').select('*').eq('id', taskId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Task not found.', 404, 'not_found');
  const project = await assertProjectInOrg(orgId, String(existing.project_id));
  if (existing.status !== 'published') throw fail('Only published tasks can be assigned.', 409, 'invalid_transition');
  const { data: user } = await admin.from('app_users').select('id,account_type,display_name').eq('id', contributorId).maybeSingle<Row>();
  if (!user || user.account_type !== 'contributor') throw fail('Contributor account not found.', 404, 'contributor_not_found');
  const { data: current } = await admin
    .from('task_assignments')
    .select('*')
    .eq('task_id', taskId)
    .eq('contributor_id', contributorId)
    .maybeSingle<Row>();
  if (current && String(current.status) !== 'available') {
    throw fail('This task is already assigned to that contributor and has progress or a decision recorded.', 409, 'duplicate_assignment');
  }
  const { data, error: ie } = await admin
    .from('task_assignments')
    .upsert({ task_id: taskId, contributor_id: contributorId, status: 'available' }, { onConflict: 'task_id,contributor_id' })
    .select('*')
    .single<Row>();
  if (ie) throw ie;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_task_assigned', targetType: 'task_assignment', targetId: String(data.id), summary: `Assigned published task "${existing.title}" in project "${project.title}" to ${user.display_name}` });
  await createOrganizationNotification(orgId, {
    category: 'project',
    title: 'Task assigned to contributor',
    body: `"${String(existing.title)}" was assigned to ${String(user.display_name)}.`,
    href: '/company/tasks',
    eventKey: `task-assigned:${String(data.id)}`,
  });
  if (!current) {
    await admin.from('notifications').insert({
      recipient_user_id: contributorId,
      category: 'task',
      title: 'New task assigned',
      summary: `${project.organizationName} assigned "${String(existing.title)}" to you.`,
      detail: 'Review the task instructions and accept it before starting work.',
      action_href: '/contributor/tasks',
    });
  }
  return { id: String(data.id), taskId, contributorId, status: String(data.status), updatedAt: iso(data.updated_at) };
}

// ---------------------------------------------------------------------------
// Company support, settings, team and billing metadata
// ---------------------------------------------------------------------------

export async function listCompanySupportTickets(orgId: string, actorId: string) {
  const admin = adminClient();
  const [{ data: orgTickets }, ownTickets] = await Promise.all([
    admin.from('support_tickets').select('*').eq('organization_id', orgId).order('created_at', { ascending: false }),
    listSupportTickets(actorId),
  ]);
  const merged = new Map<string, SupportTicket & { organizationId?: string | null; requesterScope?: string }>();
  for (const t of ((orgTickets || []) as Row[]).map(mapSupportTicket)) merged.set(t.id, t);
  for (const t of ownTickets) if (!merged.has(t.id)) merged.set(t.id, t);
  return [...merged.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function createCompanySupportTicket(orgId: string, uid: string, input: { subject: string; category: SupportTicket['category']; description: string; attachmentNames?: string[] }) {
  const { data, error } = await adminClient()
    .from('support_tickets')
    .insert({
      contributor_id: uid,
      organization_id: orgId,
      requester_scope: 'company',
      reference_number: `SUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      subject: input.subject,
      category: input.category,
      description: input.description,
      status: 'submitted',
      attachment_names: input.attachmentNames || [],
      responses: [],
    })
    .select('*')
    .single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_support_created', targetType: 'support_ticket', targetId: String(data.id), summary: `Created company support ticket ${data.reference_number}` });
  return mapSupportTicket(data);
}

export async function addCompanySupportReply(orgId: string, ticketId: string, uid: string, author: string, body: string) {
  const admin = adminClient();
  const { data: ticket, error } = await admin.from('support_tickets').select('*').eq('id', ticketId).eq('organization_id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!ticket) throw fail('Company support ticket not found.', 404, 'not_found');
  if (ticket.status === 'resolved') throw fail('Resolved tickets cannot receive new replies.', 409, 'invalid_transition');
  const responses = Array.isArray(ticket.responses) ? [...(ticket.responses as Row[])] : [];
  responses.push({ id: crypto.randomUUID(), author, body, createdAt: new Date().toISOString(), authorRole: 'company' });
  const { data, error: ue } = await admin.from('support_tickets').update({ responses, status: 'in_review', updated_at: new Date().toISOString() }).eq('id', ticketId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_support_reply', targetType: 'support_ticket', targetId: ticketId, summary: `Replied to company support ticket ${ticket.reference_number}` });
  return mapSupportTicket(data);
}

export async function updateCompanySettings(orgId: string, uid: string, patch: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('organizations').select('*').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Organization not found.', 404, 'not_found');
  const update: Row = { updated_at: new Date().toISOString() };
  const colMap: Record<string, string> = {
    name: 'name', legalEntityName: 'legal_entity_name', industry: 'industry', website: 'website', country: 'country',
    timezone: 'timezone', primaryRepresentative: 'primary_representative', securityNotes: 'security_notes',
    preferredWorkforceSize: 'preferred_workforce_size',
  };
  for (const [key, col] of Object.entries(colMap)) {
    if (typeof patch[key] === 'string') update[col] = String(patch[key]).trim();
  }
  if (update.name !== undefined && String(update.name).length < 2) throw fail('Organization name is too short.', 400, 'validation_error');
  if (patch.projectGoals !== undefined) update.project_goals = patch.projectGoals;
  if (patch.domainFocus !== undefined) update.domain_focus = patch.domainFocus;
  if (patch.settings !== undefined) {
    if (typeof patch.settings !== 'object' || Array.isArray(patch.settings)) throw fail('Settings must be an object.', 400, 'validation_error');
    update.settings = { ...(existing.settings || {}), ...(patch.settings as Row) };
  }
  if (patch.billingSettings !== undefined) {
    if (typeof patch.billingSettings !== 'object' || Array.isArray(patch.billingSettings)) throw fail('Billing settings must be an object.', 400, 'validation_error');
    const bs = patch.billingSettings as Row;
    if (bs.billingContactEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(bs.billingContactEmail))) {
      throw fail('Billing contact email is invalid.', 400, 'validation_error');
    }
    update.billing_settings = { ...(existing.billing_settings || {}), ...bs };
    if (bs.billingCurrency !== undefined) update.billing_currency = String(bs.billingCurrency);
    if (bs.billingContactEmail !== undefined) update.billing_contact_email = String(bs.billingContactEmail);
  }
  const { data, error: ue } = await admin.from('organizations').update(update).eq('id', orgId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_settings_updated', targetType: 'organization', targetId: orgId, summary: `Updated organization settings for "${data.name}"` });
  return { organization: mapOrganization(data), settings: data.settings || {}, billingSettings: data.billing_settings || {} };
}

export async function updateOrganizationMember(orgId: string, memberId: string, actorId: string, patch: Record<string, unknown>): Promise<OrganizationMember> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('organization_members').select('*').eq('id', memberId).eq('organization_id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Organization member not found.', 404, 'not_found');
  if (String(existing.user_id) === actorId && (patch.role !== undefined || patch.status !== undefined)) {
    throw fail('You cannot change your own organization role or status.', 403, 'separation_of_duties');
  }
  if (String(existing.role) === 'owner' && patch.role !== undefined && patch.role !== 'owner') {
    const { count } = await admin.from('organization_members').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('role', 'owner').eq('status', 'active');
    if ((count || 0) <= 1) throw fail('An organization must keep at least one active owner.', 409, 'last_owner');
  }
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.role !== undefined) {
    if (!['owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer'].includes(String(patch.role))) throw fail('Invalid member role.', 400, 'invalid_role');
    update.role = patch.role;
  }
  if (patch.status !== undefined) {
    if (!['active', 'suspended'].includes(String(patch.status))) throw fail('Invalid member status.', 400, 'invalid_status');
    update.status = patch.status;
  }
  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'update', table: 'organization_members', id: memberId, patch: update, where: { role: String(existing.role), status: String(existing.status) } }],
      {
        actor_id: actorId,
        actor_email: '',
        actor_role: 'company',
        action: 'company_member_updated',
        target_type: 'organization_member',
        target_id: memberId,
        summary: `Updated organization member role/status to ${String(update.role ?? existing.role)}/${String(update.status ?? existing.status)}`,
        metadata: { organizationId: orgId },
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Organization membership changed before this update completed.', 409, 'concurrent_update');
    throw ue;
  }
  const { data, error: re } = await admin.from('organization_members').select('*, app_users(display_name,email)').eq('id', memberId).single<Row>();
  if (re) throw re;
  return mapMembership({ ...data, app_users: Array.isArray(data.app_users) ? data.app_users[0] : data.app_users });
}

export async function revokeTeamInvitation(orgId: string, invitationId: string, actorId: string): Promise<CompanyTeamInvitation> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('organization_invitations').select('*').eq('id', invitationId).eq('organization_id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Invitation not found.', 404, 'not_found');
  if (existing.status !== 'pending') throw fail('Only pending invitations can be revoked.', 409, 'invalid_transition');
  const { data, error: ue } = await admin.from('organization_invitations').update({ status: 'revoked', updated_at: new Date().toISOString() }).eq('id', invitationId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId, actorEmail: '', actorRole: 'company', action: 'company_invitation_revoked', targetType: 'organization_invitation', targetId: invitationId, summary: `Revoked team invitation for ${data.email}` });
  return mapTeamInvitation(data);
}

export async function acceptTeamInvitation(invitationId: string, uid: string, email: string) {
  const admin = adminClient();
  const { data: invitation, error } = await admin.from('organization_invitations').select('*').eq('id', invitationId).maybeSingle<Row>();
  if (error) throw error;
  if (!invitation) throw fail('Invitation not found.', 404, 'not_found');
  if (invitation.status !== 'pending') throw fail('Invitation is no longer pending.', 409, 'invalid_transition');
  if (String(invitation.email).toLowerCase() !== email.toLowerCase()) throw fail('This invitation belongs to a different email address.', 403, 'invitation_email_mismatch');
  const { data: orgId, error: rpcError } = await admin.rpc('accept_organization_invitation', {
    p_invitation_id: invitationId,
    p_user_id: uid,
    p_email: email,
  });
  if (rpcError) {
    const msg = String(rpcError.message || '');
    if (msg.includes('already_in_organization')) throw fail('You already belong to an organization.', 409, 'already_in_organization');
    if (msg.includes('invitation_not_found')) throw fail('Invitation is no longer pending.', 409, 'invalid_transition');
    throw rpcError;
  }
  const bundle = await getOrganizationBundle(String(orgId));
  await writeAudit({ actorId: uid, actorEmail: email, actorRole: 'company', action: 'company_invitation_accepted', targetType: 'organization', targetId: String(orgId), summary: `Accepted team invitation as ${invitation.role}` });
  await createOrganizationNotification(String(orgId), {
    category: 'system',
    title: 'Team member joined',
    body: `${email} accepted the team invitation as ${String(invitation.role).replace(/_/g, ' ')}.`,
    href: '/company/team',
    eventKey: `team-member-joined:${invitationId}`,
  });
  return { organizationId: String(orgId), role: String(invitation.role), organization: bundle?.organization || null };
}

export async function updateCompanyBillingSettings(orgId: string, uid: string, patch: Record<string, unknown>) {
  if (patch.billingContactEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(patch.billingContactEmail))) {
    throw fail('Billing contact email is invalid.', 400, 'validation_error');
  }
  if (patch.billingCurrency !== undefined && !['USD', 'EUR', 'GBP', 'CAD', 'AUD'].includes(String(patch.billingCurrency))) {
    throw fail('Unsupported billing currency.', 400, 'invalid_currency');
  }
  const admin = adminClient();
  const { data: existing, error } = await admin.from('organizations').select('*').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Organization not found.', 404, 'not_found');
  const merged = {
    ...(existing.billing_settings || {}),
    ...(patch.purchaseOrderRequired !== undefined ? { purchaseOrderRequired: Boolean(patch.purchaseOrderRequired) } : {}),
    ...(typeof patch.invoiceNotes === 'string' ? { invoiceNotes: patch.invoiceNotes.trim().slice(0, 500) } : {}),
    ...(typeof patch.taxReference === 'string' ? { taxReference: patch.taxReference.trim().slice(0, 100) } : {}),
  };
  const update: Row = { billing_settings: merged, updated_at: new Date().toISOString() };
  if (patch.billingContactEmail !== undefined) update.billing_contact_email = patch.billingContactEmail;
  if (patch.billingCurrency !== undefined) update.billing_currency = patch.billingCurrency;
  const { data, error: ue } = await admin.from('organizations').update(update).eq('id', orgId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_billing_settings_updated', targetType: 'organization', targetId: orgId, summary: 'Updated billing settings and invoice metadata defaults' });
  return { organization: mapOrganization(data), billingSettings: data.billing_settings || {} };
}

export async function updateInvoiceMetadata(orgId: string, invoiceId: string, uid: string, metadata: Record<string, unknown>) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('invoices').select('*').eq('id', invoiceId).eq('organization_id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Invoice not found.', 404, 'not_found');
  const clean: Row = {
    purchaseOrderNumber: String(metadata.purchaseOrderNumber || '').slice(0, 80),
    costCenter: String(metadata.costCenter || '').slice(0, 80),
    notes: String(metadata.notes || '').slice(0, 500),
  };
  const { data, error: ue } = await admin.from('invoices').update({ metadata: { ...(existing.metadata || {}), ...clean }, updated_at: new Date().toISOString() }).eq('id', invoiceId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'company', action: 'company_invoice_metadata_updated', targetType: 'invoice', targetId: invoiceId, summary: `Updated metadata for invoice ${data.invoice_number} (status unchanged)` });
  return { id: String(data.id), invoiceNumber: String(data.invoice_number), status: String(data.status), metadata: data.metadata || {} };
}

// ---------------------------------------------------------------------------
// Administrator: role management
// ---------------------------------------------------------------------------

export async function listAdminRoleUsers() {
  const admin = adminClient();
  const [{ data: users, error }, { data: roles }] = await Promise.all([
    admin.from('app_users').select('id,email,display_name,account_type,is_synthetic,created_at').order('created_at', { ascending: false }).limit(500),
    admin.from('user_roles').select('user_id,role,granted_by,created_at'),
  ]);
  if (error) throw error;
  const roleMap = new Map<string, string[]>();
  const adminGrantMap = new Map<string, { grantedBy: string | null; grantedAt: string | null }>();
  for (const r of (roles || []) as Row[]) {
    const list = roleMap.get(String(r.user_id)) || [];
    list.push(String(r.role));
    roleMap.set(String(r.user_id), list);
    if (String(r.role) === 'admin') {
      adminGrantMap.set(String(r.user_id), {
        grantedBy: r.granted_by ? String(r.granted_by) : null,
        grantedAt: r.created_at ? iso(r.created_at) : null,
      });
    }
  }
  return ((users || []) as Row[]).map((u) => {
    const grant = adminGrantMap.get(String(u.id));
    return {
      uid: String(u.id),
      email: String(u.email || ''),
      displayName: String(u.display_name || ''),
      accountType: String(u.account_type || 'contributor'),
      roles: roleMap.get(String(u.id)) || [],
      isAdmin: (roleMap.get(String(u.id)) || []).includes('admin'),
      adminGrantedBy: grant?.grantedBy || null,
      adminGrantedAt: grant?.grantedAt || null,
      createdAt: iso(u.created_at),
    };
  });
}

export function isTrustedGrantAuthority(actorId: string, actorEmail?: string | null): boolean {
  // Preview/development mode: the seeded preview admin is a trusted authority
  // only when preview auth is active. This keeps demos and tests functional
  // without weakening production.
  if (!IS_PROD && actorId === 'dev-preview-admin') {
    return true;
  }
  const owners = getTrustedPlatformOwners();
  if (owners.length === 0) return false;
  const id = actorId.trim().toLowerCase();
  const email = (actorEmail || '').trim().toLowerCase();
  return owners.includes(id) || (email.length > 0 && owners.includes(email));
}

export async function grantAdminRole(targetUid: string, actorId: string, actorEmail?: string | null) {
  const admin = adminClient();
  if (!isTrustedGrantAuthority(actorId, actorEmail)) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'admin_role_grant_rejected', targetType: 'user_role', targetId: targetUid, summary: 'Rejected administrator grant: trusted grant authority required.' }).catch(() => undefined);
    throw fail('Trusted platform owner authority is required to grant administrator access.', 403, 'grant_authority_required');
  }
  if (targetUid === actorId) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'admin_role_grant_rejected', targetType: 'user_role', targetId: targetUid, summary: 'Rejected self-promotion attempt.' }).catch(() => undefined);
    throw fail('You cannot grant an administrator role to yourself.', 403, 'separation_of_duties');
  }
  const { data: user, error } = await admin.from('app_users').select('id,email,display_name').eq('id', targetUid).maybeSingle<Row>();
  if (error) throw error;
  if (!user) throw fail('User not found.', 404, 'user_not_found');

  const { data: existing } = await admin.from('user_roles').select('id').eq('user_id', targetUid).eq('role', 'admin').maybeSingle<Row>();
  if (existing) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'admin_role_grant_rejected', targetType: 'user_role', targetId: targetUid, summary: `Duplicate administrator grant attempt for ${user.email}.` }).catch(() => undefined);
    throw fail('User already has an administrator role.', 409, 'duplicate_grant');
  }

  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'insert', table: 'user_roles', row: { user_id: targetUid, role: 'admin', granted_by: actorId } }],
      {
        actor_id: actorId,
        actor_email: actorEmail || '',
        actor_role: 'admin',
        action: 'admin_role_granted',
        target_type: 'user_role',
        target_id: targetUid,
        summary: `Granted administrator role to ${user.email}`,
      },
    );
  } catch (ie: any) {
    if (ie?.code === '23505') throw fail('User already has an administrator role.', 409, 'duplicate_grant');
    throw ie;
  }
  return { uid: targetUid, email: String(user.email || ''), displayName: String(user.display_name || ''), roles: ['admin'], isAdmin: true };
}

export async function revokeAdminRole(targetUid: string, actorId: string, actorEmail?: string | null) {
  if (targetUid === actorId) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'admin_role_revocation_rejected', targetType: 'user_role', targetId: targetUid, summary: 'Rejected self-revocation attempt.' }).catch(() => undefined);
    throw fail('You cannot revoke your own administrator role.', 403, 'separation_of_duties');
  }
  const admin = adminClient();
  const { data: user, error } = await admin.from('app_users').select('id,email,display_name').eq('id', targetUid).maybeSingle<Row>();
  if (error) throw error;
  if (!user) throw fail('User not found.', 404, 'user_not_found');

  const { data: existing } = await admin.from('user_roles').select('id').eq('user_id', targetUid).eq('role', 'admin').maybeSingle<Row>();
  if (!existing) throw fail('User does not have an administrator role.', 404, 'role_not_found');

  // Last-administrator protection.
  const { count } = await admin.from('user_roles').select('id', { count: 'exact', head: true }).eq('role', 'admin');
  if ((count || 0) <= 1) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'admin_role_revocation_rejected', targetType: 'user_role', targetId: targetUid, summary: 'Rejected revocation: last administrator protected.' }).catch(() => undefined);
    throw fail('Cannot revoke the last active administrator.', 409, 'last_administrator_protected');
  }

  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'delete', table: 'user_roles', id: String(existing.id) }],
      {
        actor_id: actorId,
        actor_email: actorEmail || '',
        actor_role: 'admin',
        action: 'admin_role_revoked',
        target_type: 'user_role',
        target_id: targetUid,
        summary: `Revoked administrator role from ${user.email}`,
      },
    );
  } catch (de: any) {
    if (String(de?.message || '').includes('matched 0 rows')) throw fail('User does not have an administrator role.', 404, 'role_not_found');
    throw de;
  }
  return { uid: targetUid, email: String(user.email || ''), displayName: String(user.display_name || ''), roles: [], isAdmin: false };
}

// ---------------------------------------------------------------------------
// Administrator: account lifecycle (suspension / reactivation)
// ---------------------------------------------------------------------------

export async function listAdminAccounts(filters: { q?: string; accountType?: string; status?: string } = {}) {
  const admin = adminClient();
  let query = admin
    .from('app_users')
    .select('id,email,display_name,account_type,account_status,onboarding_status,is_preview_account,is_synthetic,created_at,updated_at')
    .order('created_at', { ascending: false })
    .limit(500);
  if (filters.accountType) query = query.eq('account_type', filters.accountType);
  if (filters.status) query = query.eq('account_status', filters.status);
  const { data, error } = await query;
  if (error) throw error;
  let rows = ((data || []) as Row[]).map((u) => ({
    uid: String(u.id),
    email: String(u.email || ''),
    displayName: String(u.display_name || ''),
    accountType: String(u.account_type || 'contributor'),
    accountStatus: String(u.account_status || 'active'),
    onboardingStatus: String(u.onboarding_status || ''),
    isPreviewAccount: Boolean(u.is_preview_account),
    isSynthetic: Boolean(u.is_synthetic),
    createdAt: iso(u.created_at),
    updatedAt: iso(u.updated_at),
  }));
  if (filters.q) {
    const q = filters.q.trim().toLowerCase();
    rows = rows.filter((r) => (r.email + ' ' + r.displayName + ' ' + r.uid).toLowerCase().includes(q));
  }
  return rows;
}

export async function getAccountStatusEvents(userId: string) {
  const admin = adminClient();
  const { data, error } = await admin
    .from('account_status_events')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return ((data || []) as Row[]).map((e) => ({
    id: String(e.id),
    userId: String(e.user_id),
    actorId: e.actor_id ? String(e.actor_id) : null,
    previousStatus: String(e.previous_status),
    newStatus: String(e.new_status),
    reason: String(e.reason || ''),
    organizationId: e.organization_id ? String(e.organization_id) : null,
    createdAt: iso(e.created_at),
  }));
}

export async function suspendAccount(targetUid: string, actorId: string, actorEmail: string | null, reason: string, organizationId?: string | null) {
  const admin = adminClient();
  if (!reason || reason.trim().length < 3) throw fail('A suspension reason is required.', 400, 'reason_required');
  if (targetUid === actorId) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Rejected self-suspension attempt.' }).catch(() => undefined);
    throw fail('You cannot suspend your own account.', 403, 'self_suspension_forbidden');
  }
  if (isTrustedGrantAuthority(actorId, actorEmail)) {
    // Platform owners are protected from suspension by non-owners; owners may suspend others.
  } else {
    // Non-owner administrators may still suspend contributor/company accounts.
  }

  const { data: user, error } = await admin.from('app_users').select('id,email,display_name,account_type,account_status').eq('id', targetUid).maybeSingle<Row>();
  if (error) throw error;
  if (!user) throw fail('User not found.', 404, 'user_not_found');

  // Protect trusted platform owners from suspension.
  if (isTrustedGrantAuthority(targetUid, String(user.email || ''))) {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Rejected suspension of protected platform owner.' }).catch(() => undefined);
    throw fail('Protected platform owners cannot be suspended.', 403, 'protected_account');
  }

  // Last-administrator protection.
  const { data: roles } = await admin.from('user_roles').select('user_id').eq('user_id', targetUid).eq('role', 'admin');
  const isAdmin = (roles || []).length > 0;
  if (isAdmin) {
    const { count } = await admin.from('user_roles').select('id', { count: 'exact', head: true }).eq('role', 'admin');
    if ((count || 0) <= 1) {
      await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Rejected suspension: last administrator protected.' }).catch(() => undefined);
      throw fail('Cannot suspend the last active administrator.', 409, 'last_administrator_protected');
    }
  }

  if (String(user.account_status) === 'suspended') {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'account_suspension_rejected', targetType: 'account', targetId: targetUid, summary: 'Duplicate suspension attempt.' }).catch(() => undefined);
    throw fail('Account is already suspended.', 409, 'already_suspended');
  }

  const previousStatus = String(user.account_status || 'active');
  const now = new Date().toISOString();
  try {
    await applyAuditedMutation(
      admin,
      [
        {
          op: 'update',
          table: 'app_users',
          id: targetUid,
          patch: { account_status: 'suspended', suspended_at: now, suspended_by: actorId, suspension_reason: reason.trim(), updated_at: now },
          where: { account_status: previousStatus },
        },
        {
          op: 'insert',
          table: 'account_status_events',
          row: { user_id: targetUid, actor_id: actorId, previous_status: previousStatus, new_status: 'suspended', reason: reason.trim(), organization_id: organizationId || null },
        },
      ],
      {
        actor_id: actorId,
        actor_email: actorEmail || '',
        actor_role: 'admin',
        action: 'account_suspended',
        target_type: 'account',
        target_id: targetUid,
        summary: `Suspended account ${user.email}: ${reason.trim()}`,
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Account status changed before this request completed.', 409, 'concurrent_update');
    throw ue;
  }
  return { uid: targetUid, email: String(user.email || ''), displayName: String(user.display_name || ''), accountType: String(user.account_type || 'contributor'), accountStatus: 'suspended', reason: reason.trim(), suspendedAt: now };
}

export async function reactivateAccount(targetUid: string, actorId: string, actorEmail: string | null, reason: string, organizationId?: string | null) {
  const admin = adminClient();
  if (!reason || reason.trim().length < 3) throw fail('A reactivation reason is required.', 400, 'reason_required');
  const { data: user, error } = await admin.from('app_users').select('id,email,display_name,account_type,account_status').eq('id', targetUid).maybeSingle<Row>();
  if (error) throw error;
  if (!user) throw fail('User not found.', 404, 'user_not_found');
  if (String(user.account_status) !== 'suspended') {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'account_reactivation_rejected', targetType: 'account', targetId: targetUid, summary: 'Reactivation attempted on non-suspended account.' }).catch(() => undefined);
    throw fail('Account is not suspended.', 409, 'not_suspended');
  }
  const previousStatus = 'suspended';
  const now = new Date().toISOString();
  try {
    await applyAuditedMutation(
      admin,
      [
        {
          op: 'update',
          table: 'app_users',
          id: targetUid,
          patch: { account_status: 'active', reactivated_at: now, reactivated_by: actorId, reactivation_reason: reason.trim(), updated_at: now },
          where: { account_status: previousStatus },
        },
        {
          op: 'insert',
          table: 'account_status_events',
          row: { user_id: targetUid, actor_id: actorId, previous_status: previousStatus, new_status: 'active', reason: reason.trim(), organization_id: organizationId || null },
        },
      ],
      {
        actor_id: actorId,
        actor_email: actorEmail || '',
        actor_role: 'admin',
        action: 'account_reactivated',
        target_type: 'account',
        target_id: targetUid,
        summary: `Reactivated account ${user.email}: ${reason.trim()}`,
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Account status changed before this request completed.', 409, 'concurrent_update');
    throw ue;
  }
  return { uid: targetUid, email: String(user.email || ''), displayName: String(user.display_name || ''), accountType: String(user.account_type || 'contributor'), accountStatus: 'active', reason: reason.trim(), reactivatedAt: now };
}

// ---------------------------------------------------------------------------
// Administrator: assessment publishing and review decisions
// ---------------------------------------------------------------------------

export async function updateAssessmentStatus(assessmentId: string, actorId: string, nextStatus: string) {
  if (!['published', 'archived'].includes(nextStatus)) throw fail('Assessment status can only move to published or archived here.', 400, 'invalid_status');
  const admin = adminClient();
  const { data: existing, error } = await admin.from('assessments').select('*').eq('id', assessmentId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Assessment not found.', 404, 'not_found');
  const current = String(existing.status);
  const allowed: Record<string, string[]> = { draft: ['published', 'archived'], published: ['archived'], archived: [] };
  if (!allowed[current]?.includes(nextStatus)) throw fail(`Invalid assessment transition ${current} -> ${nextStatus}.`, 409, 'invalid_transition');
  if (nextStatus === 'published') {
    const { count } = await admin.from('assessment_questions').select('id', { count: 'exact', head: true }).eq('assessment_id', assessmentId);
    if (!count) throw fail('An assessment needs at least one question before publishing.', 409, 'questions_required');
  }
  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'update', table: 'assessments', id: assessmentId, patch: { status: nextStatus, updated_at: new Date().toISOString() }, where: { status: current } }],
      {
        actor_id: actorId,
        actor_email: '',
        actor_role: 'admin',
        action: nextStatus === 'published' ? 'admin_assessment_published' : 'admin_assessment_archived',
        target_type: 'assessment',
        target_id: assessmentId,
        summary: `Set assessment "${existing.title}" to ${nextStatus}`,
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Assessment status changed before this request completed.', 409, 'concurrent_update');
    throw ue;
  }
  return (await listAdminAssessments()).find((a) => a.id === assessmentId);
}

export async function decideAssessmentAttempt(attemptId: string, actorId: string, input: { outcome: 'passed' | 'not_passed'; feedback: string; retakeEligible: boolean }) {
  const admin = adminClient();
  let { data: result, error } = await admin.from('assessment_results').select('*').eq('attempt_id', attemptId).maybeSingle<Row>();
  if (error) throw error;
  if (!result) {
    const fallback = await admin.from('assessment_results').select('*').eq('id', attemptId).maybeSingle<Row>();
    if (fallback.error) throw fallback.error;
    result = fallback.data;
  }
  if (!result) throw fail('Assessment result not found.', 404, 'not_found');
  if (String(result.contributor_id) === actorId) throw fail('You cannot review your own assessment result.', 403, 'separation_of_duties');
  if (!['submitted', 'under_evaluation'].includes(String(result.status))) throw fail('Only submitted or under-evaluation results can be reviewed.', 409, 'invalid_transition');
  const now = new Date().toISOString();
  try {
    await applyAuditedMutation(
      admin,
      [
        {
          op: 'update',
          table: 'assessment_results',
          id: String(result.id),
          patch: {
            status: input.outcome,
            official_outcome_label: input.outcome === 'passed' ? 'Passed — reviewer decision' : 'Not passed — reviewer decision',
            feedback: input.feedback,
            score_released: true,
            retake_eligible: input.retakeEligible,
            evaluated_at: now,
            reviewed_by: actorId,
            updated_at: now,
          },
          where: { status: String(result.status) },
        },
        { op: 'update', table: 'assessment_attempts', id: String(result.attempt_id), patch: { status: input.outcome, updated_at: now } },
      ],
      {
        actor_id: actorId,
        actor_email: '',
        actor_role: 'admin',
        action: 'admin_assessment_attempt_reviewed',
        target_type: 'assessment_result',
        target_id: String(result.id),
        summary: `Reviewed assessment attempt ${result.submission_reference} as ${input.outcome}`,
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Assessment result changed before this review completed.', 409, 'concurrent_update');
    throw ue;
  }
  return { id: String(result.id), attemptId: String(result.attempt_id), status: input.outcome, officialOutcomeLabel: input.outcome === 'passed' ? 'Passed — reviewer decision' : 'Not passed — reviewer decision', feedback: input.feedback, retakeEligible: input.retakeEligible, scoreReleased: true, evaluatedAt: now };
}

// ---------------------------------------------------------------------------
// Administrator: single opportunity authoring and lifecycle
// ---------------------------------------------------------------------------

export async function createOpportunity(uid: string, input: Opportunity): Promise<Opportunity> {
  const admin = adminClient();
  const { data: dup } = await admin.from('opportunities').select('id').eq('slug', input.slug).maybeSingle();
  if (dup) throw fail('An opportunity with this slug already exists.', 409, 'duplicate_slug');
  const row = opportunityToRow({ ...input, publicationStatus: 'draft', publishedAt: '' }, uid);
  const { data, error } = await admin.from('opportunities').insert(row).select('*').single<Row>();
  if (error) throw error;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'admin_opportunity_created', targetType: 'opportunity', targetId: String(data.id), summary: `Created draft opportunity "${data.title}"` });
  return mapOpportunityRow(data);
}

export async function updateOpportunity(uid: string, id: string, input: Opportunity): Promise<Opportunity> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('opportunities').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Opportunity not found.', 404, 'not_found');
  if (existing.publication_status === 'archived') throw fail('Archived opportunities cannot be edited.', 409, 'invalid_transition');
  if (input.slug !== existing.slug) {
    const { data: dup } = await admin.from('opportunities').select('id').eq('slug', input.slug).neq('id', id).maybeSingle();
    if (dup) throw fail('An opportunity with this slug already exists.', 409, 'duplicate_slug');
  }
  const row = opportunityToRow({ ...input, publicationStatus: String(existing.publication_status) as Opportunity['publicationStatus'], publishedAt: existing.published_at ? iso(existing.published_at) : '' }, existing.created_by ? String(existing.created_by) : uid);
  delete row.created_by;
  const { data, error: ue } = await admin.from('opportunities').update({ ...row, updated_at: new Date().toISOString() }).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: 'admin_opportunity_updated', targetType: 'opportunity', targetId: id, summary: `Updated opportunity "${data.title}"` });
  return mapOpportunityRow(data);
}

export async function setOpportunityStatus(uid: string, id: string, nextStatus: string): Promise<Opportunity> {
  if (!['draft', 'pending_approval', 'published', 'archived'].includes(nextStatus)) throw fail('Invalid opportunity status.', 400, 'invalid_status');
  const admin = adminClient();
  const { data: existing, error } = await admin.from('opportunities').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Opportunity not found.', 404, 'not_found');
  const current = String(existing.publication_status);
  const allowed: Record<string, string[]> = {
    draft: ['pending_approval', 'published', 'archived'],
    pending_approval: ['published', 'draft', 'archived'],
    published: ['archived'],
    archived: ['draft'],
  };
  if (!allowed[current]?.includes(nextStatus)) throw fail(`Invalid opportunity transition ${current} -> ${nextStatus}.`, 409, 'invalid_transition');
  const update: Row = { publication_status: nextStatus, updated_at: new Date().toISOString() };
  if (nextStatus === 'published') update.published_at = new Date().toISOString();
  const { data, error: ue } = await admin.from('opportunities').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId: uid, actorEmail: '', actorRole: 'admin', action: `admin_opportunity_${nextStatus}`, targetType: 'opportunity', targetId: id, summary: `Set opportunity "${data.title}" to ${nextStatus}` });
  return mapOpportunityRow(data);
}

// ---------------------------------------------------------------------------
// Administrator: payout review, disputes and support status
// ---------------------------------------------------------------------------

export async function updatePayoutStatus(payoutId: string, actorId: string, input: { status: string; note: string }) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('payouts').select('*').eq('id', payoutId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Payout record not found.', 404, 'not_found');
  const current = String(existing.status);
  if (input.status === 'paid') {
    throw fail('Payouts cannot be marked paid until an approved payment provider confirms settlement.', 409, 'payment_provider_unconfigured');
  }
  const allowed: Record<string, string[]> = {
    not_eligible: [], pending: ['on_hold', 'requires_action', 'failed'], processing: ['on_hold', 'failed', 'requires_action'],
    on_hold: ['pending', 'failed'], requires_action: ['pending', 'failed'], failed: ['pending'], paid: [],
  };
  if (!allowed[current]?.includes(input.status)) throw fail(`Invalid payout status transition ${current} -> ${input.status}.`, 409, 'invalid_transition');
  if (!input.note.trim()) throw fail('A status note is required for payout review decisions.', 400, 'validation_error');
  const now = new Date().toISOString();
  const note = input.note.trim().slice(0, 1000);
  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'update', table: 'payouts', id: payoutId, patch: { status: input.status, status_note: note, updated_at: now }, where: { status: current } }],
      {
        actor_id: actorId,
        actor_email: '',
        actor_role: 'admin',
        action: 'admin_payout_status_updated',
        target_type: 'payout',
        target_id: payoutId,
        summary: `Reviewed payout ${existing.reference}: ${current} -> ${input.status}`,
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Payout status changed before this review completed.', 409, 'concurrent_update');
    throw ue;
  }
  return { id: String(existing.id), reference: String(existing.reference), contributorId: String(existing.contributor_id), amount: Number(existing.amount), currency: String(existing.currency), status: input.status, statusNote: note, updatedAt: now };
}

export async function updateDispute(id: string, actorId: string, input: { status: string; resolutionNotes: string }) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('disputes').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Dispute not found.', 404, 'not_found');
  const current = String(existing.status);
  const allowed: Record<string, string[]> = { open: ['investigating', 'resolved', 'closed'], investigating: ['resolved', 'closed'], resolved: ['closed'], closed: [] };
  if (!allowed[current]?.includes(input.status)) throw fail(`Invalid dispute transition ${current} -> ${input.status}.`, 409, 'invalid_transition');
  if (['resolved', 'closed'].includes(input.status) && input.resolutionNotes.trim().length < 3) {
    throw fail('Resolution notes are required before resolving or closing a dispute.', 400, 'resolution_required');
  }
  const update: Row = { status: input.status, updated_at: new Date().toISOString() };
  if (input.resolutionNotes.trim()) update.resolution_notes = input.resolutionNotes.trim().slice(0, 2000);
  if (['resolved', 'closed'].includes(input.status)) {
    update.resolved_by = actorId;
    update.resolved_at = new Date().toISOString();
  }
  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'update', table: 'disputes', id, patch: update, where: { status: current } }],
      {
        actor_id: actorId,
        actor_email: '',
        actor_role: 'admin',
        action: 'admin_dispute_updated',
        target_type: 'dispute',
        target_id: id,
        summary: `Dispute ${existing.reference}: ${current} -> ${input.status}`,
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Dispute status changed before this update completed.', 409, 'concurrent_update');
    throw ue;
  }
  return { id: String(existing.id), reference: String(existing.reference), category: String(existing.category), partiesSummary: String(existing.parties_summary || ''), status: input.status, summary: String(existing.summary || ''), resolutionNotes: String(update.resolution_notes ?? existing.resolution_notes ?? ''), updatedAt: String(update.updated_at) };
}

export async function updateSupportTicketStatus(ticketId: string, actorId: string, nextStatus: string) {
  if (!['in_review', 'resolved'].includes(nextStatus)) throw fail('Support status can only move to in_review or resolved.', 400, 'invalid_status');
  const admin = adminClient();
  const { data: existing, error } = await admin.from('support_tickets').select('*').eq('id', ticketId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Support ticket not found.', 404, 'not_found');
  const current = String(existing.status);
  const allowed: Record<string, string[]> = { draft_local_preview: ['in_review'], submitted: ['in_review', 'resolved'], in_review: ['resolved'], resolved: [] };
  if (!allowed[current]?.includes(nextStatus)) throw fail(`Invalid support ticket transition ${current} -> ${nextStatus}.`, 409, 'invalid_transition');
  const { data, error: ue } = await admin.from('support_tickets').update({ status: nextStatus, updated_at: new Date().toISOString() }).eq('id', ticketId).select('*').single<Row>();
  if (ue) throw ue;
  await writeAudit({ actorId, actorEmail: '', actorRole: 'admin', action: 'admin_support_status_updated', targetType: 'support_ticket', targetId: ticketId, summary: `Support ticket ${data.reference_number}: ${current} -> ${nextStatus}` });
  return mapSupportTicket(data);
}

// ---------------------------------------------------------------------------
// Administrator: organization governance (suspension / reactivation)
// ---------------------------------------------------------------------------

export async function listAdminOrganizations(filters: { q?: string; status?: string } = {}) {
  const admin = adminClient();
  let query = admin.from('organizations').select('*').order('created_at', { ascending: false }).limit(500);
  if (filters.status) query = query.eq('status', filters.status);
  const { data, error } = await query;
  if (error) throw error;
  let rows = ((data || []) as Row[]).map(mapOrganization);
  if (filters.q) {
    const q = filters.q.trim().toLowerCase();
    rows = rows.filter((r) => (r.name + ' ' + (r.legalEntityName || '') + ' ' + r.id).toLowerCase().includes(q));
  }
  return rows;
}

export async function getOrganizationStatusEvents(orgId: string) {
  const admin = adminClient();
  const { data, error } = await admin
    .from('organization_status_events')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return ((data || []) as Row[]).map((e) => ({
    id: String(e.id),
    organizationId: String(e.organization_id),
    actorId: e.actor_id ? String(e.actor_id) : null,
    previousStatus: String(e.previous_status),
    newStatus: String(e.new_status),
    reason: String(e.reason || ''),
    createdAt: iso(e.created_at),
  }));
}

export async function suspendOrganization(orgId: string, actorId: string, actorEmail: string | null, reason: string) {
  const admin = adminClient();
  if (!reason || reason.trim().length < 3) throw fail('A suspension reason is required.', 400, 'reason_required');
  const { data: org, error } = await admin.from('organizations').select('id,name,status').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!org) throw fail('Organization not found.', 404, 'not_found');
  if (String(org.status || 'active') === 'suspended') {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'organization_suspension_rejected', targetType: 'organization', targetId: orgId, summary: 'Duplicate organization suspension attempt.' }).catch(() => undefined);
    throw fail('Organization is already suspended.', 409, 'already_suspended');
  }
  const previousStatus = String(org.status || 'active');
  const now = new Date().toISOString();
  try {
    await applyAuditedMutation(
      admin,
      [
        {
          op: 'update',
          table: 'organizations',
          id: orgId,
          patch: { status: 'suspended', suspended_at: now, suspended_by: actorId, suspension_reason: reason.trim(), updated_at: now },
          where: { status: previousStatus },
        },
        {
          op: 'insert',
          table: 'organization_status_events',
          row: { organization_id: orgId, actor_id: actorId, previous_status: previousStatus, new_status: 'suspended', reason: reason.trim() },
        },
      ],
      {
        actor_id: actorId,
        actor_email: actorEmail || '',
        actor_role: 'admin',
        action: 'organization_suspended',
        target_type: 'organization',
        target_id: orgId,
        summary: `Suspended organization ${org.name}: ${reason.trim()}`,
        metadata: { organizationId: orgId },
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Organization status changed before this request completed.', 409, 'concurrent_update');
    throw ue;
  }
  const updated = await admin.from('organizations').select('*').eq('id', orgId).single<Row>();
  return mapOrganization(updated.data as Row);
}

export async function reactivateOrganization(orgId: string, actorId: string, actorEmail: string | null, reason: string) {
  const admin = adminClient();
  if (!reason || reason.trim().length < 3) throw fail('A reactivation reason is required.', 400, 'reason_required');
  const { data: org, error } = await admin.from('organizations').select('id,name,status').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!org) throw fail('Organization not found.', 404, 'not_found');
  if (String(org.status || 'active') !== 'suspended') {
    await writeAudit({ actorId, actorEmail: actorEmail || '', actorRole: 'admin', action: 'organization_reactivation_rejected', targetType: 'organization', targetId: orgId, summary: 'Reactivation attempted on non-suspended organization.' }).catch(() => undefined);
    throw fail('Organization is not suspended.', 409, 'not_suspended');
  }
  const previousStatus = 'suspended';
  const now = new Date().toISOString();
  try {
    await applyAuditedMutation(
      admin,
      [
        {
          op: 'update',
          table: 'organizations',
          id: orgId,
          patch: { status: 'active', reactivated_at: now, reactivated_by: actorId, reactivation_reason: reason.trim(), updated_at: now },
          where: { status: previousStatus },
        },
        {
          op: 'insert',
          table: 'organization_status_events',
          row: { organization_id: orgId, actor_id: actorId, previous_status: previousStatus, new_status: 'active', reason: reason.trim() },
        },
      ],
      {
        actor_id: actorId,
        actor_email: actorEmail || '',
        actor_role: 'admin',
        action: 'organization_reactivated',
        target_type: 'organization',
        target_id: orgId,
        summary: `Reactivated organization ${org.name}: ${reason.trim()}`,
        metadata: { organizationId: orgId },
      },
    );
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Organization status changed before this request completed.', 409, 'concurrent_update');
    throw ue;
  }
  const updated = await admin.from('organizations').select('*').eq('id', orgId).single<Row>();
  return mapOrganization(updated.data as Row);
}

export async function getAdminOrganization(orgId: string) {
  const admin = adminClient();
  const { data, error } = await admin.from('organizations').select('*').eq('id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!data) throw fail('Organization not found.', 404, 'not_found');
  return mapOrganization(data);
}

export async function getAdminOrganizationMembers(orgId: string) {
  const bundle = await (await import('./supabasePlatformRepository')).getOrganizationBundle(orgId);
  return bundle ? bundle.members : [];
}

export async function removeOrganizationMember(orgId: string, memberId: string, actorId: string) {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('organization_members').select('*').eq('id', memberId).eq('organization_id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw fail('Organization member not found.', 404, 'not_found');
  if (String(existing.user_id) === actorId) throw fail('You cannot remove yourself from the organization.', 403, 'separation_of_duties');
  if (String(existing.role) === 'owner') {
    const { count } = await admin.from('organization_members').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('role', 'owner').eq('status', 'active');
    if ((count || 0) <= 1) throw fail('An organization must keep at least one active owner.', 409, 'last_owner');
  }
  try {
    await applyAuditedMutation(
      admin,
      [{ op: 'delete', table: 'organization_members', id: memberId }],
      {
        actor_id: actorId,
        actor_email: '',
        actor_role: 'company',
        action: 'company_member_removed',
        target_type: 'organization_member',
        target_id: memberId,
        summary: `Removed organization member ${memberId}`,
        metadata: { organizationId: orgId },
      },
    );
  } catch (de: any) {
    if (String(de?.message || '').includes('matched 0 rows')) throw fail('Organization member not found.', 404, 'not_found');
    throw de;
  }
  return { id: memberId, removed: true };
}

export async function transferOrganizationOwnership(orgId: string, targetMemberId: string, actorId: string) {
  const admin = adminClient();
  const { data: target, error } = await admin.from('organization_members').select('*').eq('id', targetMemberId).eq('organization_id', orgId).maybeSingle<Row>();
  if (error) throw error;
  if (!target) throw fail('Target member not found.', 404, 'not_found');
  if (String(target.status) !== 'active') throw fail('Target member must be active.', 409, 'invalid_status');
  const now = new Date().toISOString();
  const mutations: Array<{
    op: 'update';
    table: 'organization_members';
    id: string;
    patch: Record<string, unknown>;
    where?: Record<string, unknown>;
  }> = [
    { op: 'update', table: 'organization_members', id: targetMemberId, patch: { role: 'owner', updated_at: now }, where: { role: String(target.role), status: 'active' } },
  ];
  // demote actor if they are an owner and not the same target
  if (String(target.user_id) !== actorId) {
    const { data: actorMember } = await admin.from('organization_members').select('id,role').eq('organization_id', orgId).eq('user_id', actorId).maybeSingle<Row>();
    if (actorMember && String(actorMember.role) === 'owner') {
      const { count } = await admin.from('organization_members').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('role', 'owner').eq('status', 'active');
      if ((count || 0) > 1) {
        mutations.push({ op: 'update', table: 'organization_members', id: String(actorMember.id), patch: { role: 'admin', updated_at: now }, where: { role: 'owner' } });
      }
    }
  }
  try {
    await applyAuditedMutation(admin, mutations, {
      actor_id: actorId,
      actor_email: '',
      actor_role: 'company',
      action: 'company_ownership_transferred',
      target_type: 'organization_member',
      target_id: targetMemberId,
      summary: `Transferred ownership to member ${targetMemberId}`,
      metadata: { organizationId: orgId },
    });
  } catch (ue: any) {
    if (String(ue?.message || '').includes('matched 0 rows')) throw fail('Organization membership changed before this transfer completed.', 409, 'concurrent_update');
    throw ue;
  }
  return { targetMemberId, transferred: true };
}
