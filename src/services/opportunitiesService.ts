import { apiRequest } from '../lib/api';
import {
  Opportunity,
  OpportunityFilterState,
  PaginatedOpportunitiesResponse,
} from '../types/opportunity';

export async function fetchPublishedOpportunities(
  filters: OpportunityFilterState,
): Promise<PaginatedOpportunitiesResponse> {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set('q', filters.search.trim());
  if (filters.category) params.set('category', filters.category);
  if (filters.expertise) params.set('expertise', filters.expertise);
  if (filters.remoteOnly) params.set('remote', 'true');
  if (filters.country) params.set('country', filters.country);
  if (filters.compensationModel) params.set('compensationModel', filters.compensationModel);
  if (filters.experienceLevel) params.set('experienceLevel', filters.experienceLevel);
  if (filters.minPay) params.set('minPay', filters.minPay);
  if (filters.maxPay) params.set('maxPay', filters.maxPay);
  params.set('page', String(filters.page));
  params.set('pageSize', String(filters.pageSize));

  return apiRequest<PaginatedOpportunitiesResponse>(
    `/api/opportunities?${params.toString()}`,
  );
}

export async function fetchOpportunityBySlug(slug: string): Promise<Opportunity | null> {
  try {
    return await apiRequest<Opportunity>(
      `/api/opportunities/${encodeURIComponent(slug)}`,
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) {
      return null;
    }
    throw error;
  }
}
