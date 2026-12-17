import { apiRequest } from '../lib/api';
import { CompanyEnquiryPayload, CompanyEnquiryResponse } from '../types/company';

export async function submitContactEnquiry(
  payload: CompanyEnquiryPayload,
): Promise<CompanyEnquiryResponse> {
  return apiRequest<CompanyEnquiryResponse>('/api/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
