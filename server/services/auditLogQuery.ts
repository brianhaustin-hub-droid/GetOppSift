import type { AdminAuditEvent } from '../../src/types/platformExtended';

export const AUDIT_PAGE_SIZE_DEFAULT = 25;
export const AUDIT_PAGE_SIZE_MAX = 100;

export interface AuditLogFilters {
  q?: string;
  action?: string;
  actor?: string;
  target?: string;
  targetType?: string;
  organizationId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogPage {
  logs: AdminAuditEvent[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const SENSITIVE_KEY_PATTERN =
  /token|secret|password|passwd|authorization|api[-_]?key|private[-_]?key|credential|cookie|session|document|content|prompt|answer|body/i;

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 400 ? `${value.slice(0, 400)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 3) return undefined;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1)).filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) continue;
      const clean = sanitizeValue(entry, depth + 1);
      if (clean !== undefined) out[key] = clean;
    }
    return out;
  }
  return undefined;
}

/** Removes token-like and private-document-like fields before audit metadata reaches clients. */
export function sanitizeAuditMetadata(metadata: unknown): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {};
  return (sanitizeValue(metadata, 0) as Record<string, unknown>) || {};
}

export function normalizeAuditFilters(input: AuditLogFilters): Required<Pick<AuditLogFilters, 'page' | 'pageSize'>> & AuditLogFilters {
  const pageRaw = Number(input.page);
  const pageSizeRaw = Number(input.pageSize);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1
    ? Math.min(AUDIT_PAGE_SIZE_MAX, Math.floor(pageSizeRaw))
    : AUDIT_PAGE_SIZE_DEFAULT;
  const trim = (value?: string) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
  return {
    q: trim(input.q),
    action: trim(input.action),
    actor: trim(input.actor),
    target: trim(input.target),
    targetType: trim(input.targetType),
    organizationId: trim(input.organizationId),
    from: trim(input.from),
    to: trim(input.to),
    page,
    pageSize,
  };
}

export function filterAuditLogsInMemory(
  logs: AdminAuditEvent[],
  rawFilters: AuditLogFilters,
): AuditLogPage {
  const filters = normalizeAuditFilters(rawFilters);
  const q = filters.q?.toLowerCase();
  const actor = filters.actor?.toLowerCase();
  const target = filters.target?.toLowerCase();
  const fromTime = filters.from ? Date.parse(filters.from) : NaN;
  const toTime = filters.to ? Date.parse(filters.to) : NaN;

  const filtered = logs.filter((log) => {
    if (q) {
      const haystack = `${log.summary} ${log.action} ${log.actorEmail} ${log.actorUid} ${log.targetId} ${log.requestId}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (filters.action && log.action !== filters.action) return false;
    if (actor && !(log.actorEmail.toLowerCase().includes(actor) || log.actorUid.toLowerCase() === actor)) return false;
    if (target && !log.targetId.toLowerCase().includes(target)) return false;
    if (filters.targetType && log.targetType !== filters.targetType) return false;
    if (filters.organizationId) {
      const orgId = filters.organizationId.toLowerCase();
      const metaOrg = typeof log.metadata?.organizationId === 'string' ? log.metadata.organizationId.toLowerCase() : '';
      if (log.targetId.toLowerCase() !== orgId && metaOrg !== orgId) return false;
    }
    if (Number.isFinite(fromTime) && Date.parse(log.createdAt) < fromTime) return false;
    if (Number.isFinite(toTime) && Date.parse(log.createdAt) > toTime) return false;
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
  const page = Math.min(filters.page, totalPages);
  const start = (page - 1) * filters.pageSize;
  return {
    logs: filtered.slice(start, start + filters.pageSize).map((log) => ({
      ...log,
      metadata: sanitizeAuditMetadata(log.metadata),
    })),
    total,
    page,
    pageSize: filters.pageSize,
    totalPages,
  };
}
