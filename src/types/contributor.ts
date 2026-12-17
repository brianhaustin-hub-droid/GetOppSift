import { ExperienceLevel } from './opportunity';

export interface ContributorProfileFoundation {
  uid: string;
  fullName: string;
  countryCode: string | null;
  timezone: string | null;
  languages: string[];
  expertiseAreas: string[];
  experienceLevel: ExperienceLevel | null;
  linkedinVerificationStatus: 'not_submitted' | 'pending_review' | 'verified' | 'rejected' | 'action_required';
  identityVerificationStatus: 'not_started' | 'pending' | 'verified' | 'failed' | 'manual_review';
  updatedAt: string;
}

export type WorkSessionState = 'idle' | 'active' | 'paused' | 'ended';

export interface WorkSessionFoundation {
  id: string;
  projectId: string;
  contributorUid: string;
  compensationModel: 'hourly' | 'task_based';
  state: WorkSessionState;
  startedAt: string;
  endedAt: string | null;
  activeSeconds: number;
  approvedSeconds: number | null;
  reviewStatus: 'pending' | 'approved' | 'revision_requested' | 'disputed';
  currency: string;
}
