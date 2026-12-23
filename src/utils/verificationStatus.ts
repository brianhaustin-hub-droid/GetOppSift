import { StatusTone } from '../components/contributor/StatusTag';
import {
  IdentityVerificationLifecycleState,
  LinkedInLifecycleState,
} from '../types/contributorPlatform';

export const IDENTITY_STATUS_META: Record<
  IdentityVerificationLifecycleState,
  { label: string; description: string; tone: StatusTone }
> = {
  not_started: {
    label: 'Not started',
    description: 'No active identity verification session has been initiated yet.',
    tone: 'neutral',
  },
  action_required: {
    label: 'Action required',
    description: 'Additional details or clearer document images are required to proceed.',
    tone: 'warning',
  },
  verification_initiated: {
    label: 'Initiated',
    description: 'Verification session parameters were recorded by the server.',
    tone: 'info',
  },
  pending: {
    label: 'Pending',
    description: 'Awaiting completion of the verification workflow.',
    tone: 'info',
  },
  under_review: {
    label: 'Under review',
    description: 'Submitted record is currently awaiting compliance review.',
    tone: 'lavender',
  },
  verified: {
    label: 'Verified',
    description: 'Identity verification requirement has been confirmed.',
    tone: 'success',
  },
  failed: {
    label: 'Declined',
    description: 'Verification did not pass review checks. You may retry or request a review.',
    tone: 'danger',
  },
  manual_review_required: {
    label: 'Manual review',
    description: 'Queued for specialist compliance inspection.',
    tone: 'warning',
  },
};

export const LINKEDIN_STATUS_META: Record<
  LinkedInLifecycleState,
  { label: string; description: string; tone: StatusTone }
> = {
  not_submitted: {
    label: 'Not submitted',
    description: 'No public LinkedIn profile URL has been submitted for review.',
    tone: 'neutral',
  },
  pending_review: {
    label: 'Pending review',
    description: 'Submitted URL is queued for manual consistency review. Never auto-verifies.',
    tone: 'lavender',
  },
  verified: {
    label: 'Verified',
    description: 'Public LinkedIn profile link matched declared background during review.',
    tone: 'success',
  },
  rejected: {
    label: 'Rejected',
    description: 'Submitted LinkedIn profile could not be verified. Check reviewer feedback.',
    tone: 'danger',
  },
  action_required: {
    label: 'Action required',
    description: 'Update or clarify your submitted LinkedIn profile URL.',
    tone: 'warning',
  },
};

export function getIdentityTone(state: IdentityVerificationLifecycleState): StatusTone {
  return IDENTITY_STATUS_META[state]?.tone || 'neutral';
}

export function getIdentityLabel(state: IdentityVerificationLifecycleState): string {
  return IDENTITY_STATUS_META[state]?.label || state.replace(/_/g, ' ');
}

export function getLinkedInTone(state: LinkedInLifecycleState): StatusTone {
  return LINKEDIN_STATUS_META[state]?.tone || 'neutral';
}

export function getLinkedInLabel(state: LinkedInLifecycleState): string {
  return LINKEDIN_STATUS_META[state]?.label || state.replace(/_/g, ' ');
}
