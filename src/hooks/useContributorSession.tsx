import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './useAuth';
import { usePlatformSession } from './usePlatformSession';
import { ContributorPlatformAdapter } from '../services/contributorContracts';
import { createProductionBoundaryAdapter } from '../services/productionContributorAdapter';
import {
  AssessmentResult,
  ContributorProfile,
  ContributorVerification,
  LinkedInVerification,
  OnboardingProgressSummary,
  Project,
} from '../types/contributorPlatform';

interface ContributorSessionContextValue {
  adapter: ContributorPlatformAdapter;
  isPreviewActive: boolean;
  canUseDevPreview: boolean;
  enterDevPreview: () => void;
  exitDevPreview: () => void;
  computeOnboardingProgress: (params: {
    profile: ContributorProfile | null;
    identity: ContributorVerification | null;
    linkedin: LinkedInVerification | null;
    results: AssessmentResult[];
    projects: Project[];
  }) => OnboardingProgressSummary;
}

const ContributorSessionContext = createContext<ContributorSessionContextValue | null>(null);

export function ContributorSessionProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const {
    canUseDevPreview,
    previewAccount,
    isPreviewActive: platformPreviewActive,
    sessionToken,
    enterPreviewAs,
    exitPreviewSession,
  } = usePlatformSession();

  const isPreviewActive =
    Boolean(import.meta.env.DEV) &&
    canUseDevPreview &&
    platformPreviewActive &&
    !user &&
    (previewAccount?.role === 'contributor' || previewAccount?.role === 'admin');

  const [devAdapter, setDevAdapter] = useState<ContributorPlatformAdapter | null>(null);

  useEffect(() => {
    let active = true;
    if (import.meta.env.DEV && isPreviewActive && !devAdapter) {
      import('../services/devContributorAdapter').then((mod) => {
        if (active) {
          setDevAdapter(mod.createDevPreviewAdapter(sessionToken));
        }
      });
    } else if (!isPreviewActive && devAdapter) {
      setDevAdapter(null);
    }
    return () => {
      active = false;
    };
  }, [isPreviewActive, devAdapter, sessionToken]);

  const adapter = useMemo<ContributorPlatformAdapter>(() => {
    if (import.meta.env.DEV && isPreviewActive && devAdapter) {
      return devAdapter;
    }
    return createProductionBoundaryAdapter(user?.uid || '', user?.email || '', sessionToken);
  }, [isPreviewActive, devAdapter, user?.uid, user?.email, sessionToken]);

  const enterDevPreview = useCallback(() => {
    if (!import.meta.env.DEV) return;
    void enterPreviewAs('contributor');
  }, [enterPreviewAs]);

  const exitDevPreview = useCallback(() => {
    exitPreviewSession();
  }, [exitPreviewSession]);

  const computeOnboardingProgress = useCallback(
    ({
      profile,
      identity,
      linkedin,
      results,
      projects,
    }: {
      profile: ContributorProfile | null;
      identity: ContributorVerification | null;
      linkedin: LinkedInVerification | null;
      results: AssessmentResult[];
      projects: Project[];
    }): OnboardingProgressSummary => {
      const profileComplete = Boolean(
        profile &&
          profile.legalName.trim() &&
          profile.countryCode.trim() &&
          profile.timezone.trim(),
      );
      const skillsComplete = Boolean(profile && profile.skills.length > 0);
      const identityComplete = identity?.status === 'verified';
      const linkedinComplete = linkedin?.status === 'verified';
      const assessmentComplete = results.some((r) => r.status === 'passed');
      const projectEligible = projects.some(
        (p) => p.status === 'qualified' || p.status === 'active',
      );

      const categories = [
        {
          id: 'profile',
          label: 'Professional profile',
          completed: profileComplete,
          detail: profileComplete
            ? 'Core profile fields provided'
            : 'Complete personal and background details',
          href: '/contributor/onboarding',
        },
        {
          id: 'skills',
          label: 'Skills and expertise',
          completed: skillsComplete,
          detail: skillsComplete
            ? `${profile?.skills.length || 0} self-declared skills added`
            : 'Select skills and language proficiencies',
          href: '/contributor/profile/skills',
        },
        {
          id: 'identity',
          label: 'Identity verification',
          completed: identityComplete,
          detail: identityComplete
            ? 'Identity verified'
            : `Status: ${identity?.status.replace(/_/g, ' ') || 'not started'}`,
          href: '/contributor/verification/identity',
        },
        {
          id: 'linkedin',
          label: 'LinkedIn profile verification',
          completed: linkedinComplete,
          detail: linkedinComplete
            ? 'Profile verified'
            : `Status: ${linkedin?.status.replace(/_/g, ' ') || 'not submitted'}`,
          href: '/contributor/verification/linkedin',
        },
        {
          id: 'assessments',
          label: 'Required assessments',
          completed: assessmentComplete,
          detail: assessmentComplete
            ? 'Qualification recorded'
            : 'No official assessment passed yet',
          href: '/contributor/assessments',
        },
        {
          id: 'eligibility',
          label: 'Project eligibility',
          completed: projectEligible,
          detail: projectEligible
            ? 'Qualified for active project workflows'
            : 'Pending profile, verification, and assessment checks',
          href: '/contributor/projects',
        },
      ];

      const completedCount = categories.filter((c) => c.completed).length;
      const overallPercent = Math.round((completedCount / categories.length) * 100);

      return { overallPercent, categories };
    },
    [],
  );

  // Wait for the preview adapter before rendering contributor pages. Without
  // this, the first render falls back to the production boundary adapter and
  // fires authenticated API calls that return 404 for a preview token.
  if (import.meta.env.DEV && isPreviewActive && !devAdapter) {
    return (
      <div className="min-h-screen bg-[#F8F8FF] flex items-center justify-center">
        <div className="text-sm font-medium text-[#737B91]">Loading preview workspace...</div>
      </div>
    );
  }

  return (
    <ContributorSessionContext.Provider
      value={{
        adapter,
        isPreviewActive,
        canUseDevPreview,
        enterDevPreview,
        exitDevPreview,
        computeOnboardingProgress,
      }}
    >
      {children}
    </ContributorSessionContext.Provider>
  );
}

export function useContributorSession(): ContributorSessionContextValue {
  const ctx = useContext(ContributorSessionContext);
  if (!ctx) {
    throw new Error('useContributorSession must be used inside ContributorSessionProvider');
  }
  return ctx;
}

export function ContributorRouteGuard({ children }: { children: React.ReactNode }) {
  const { user, profile, authReady } = useAuth();
  const { isPreviewActive } = useContributorSession();
  const location = useLocation();

  if (isPreviewActive) {
    return <>{children}</>;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F8FF] flex items-center justify-center">
        <div className="text-sm font-medium text-[#737B91]">Checking session...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  if (!user.emailVerified) {
    return <Navigate to="/verify-email" replace />;
  }

  // Trusted role comes from /api/v1/auth/me. Accounts without a trusted
  // contributor or administrator profile cannot open the contributor workspace.
  if (!profile || profile.role === 'company') {
    return <Navigate to="/platform" replace />;
  }

  return <>{children}</>;
}
