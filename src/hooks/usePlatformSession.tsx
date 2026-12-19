import React, { createContext, useCallback, useContext, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { platformApiFetch } from '../services/platformApi';
import { PlatformAccountRole, PreviewSessionAccount } from '../types/platformExtended';
import { useAuth } from './useAuth';

interface PlatformSessionContextValue {
  canUseDevPreview: boolean;
  /**
   * Bearer token for Express API calls. It is the development preview token
   * while a preview session is active, and the signed-in Supabase Auth access
   * token otherwise.
   */
  sessionToken: string | null;
  previewAccount: PreviewSessionAccount | null;
  activeRole: PlatformAccountRole | null;
  isPreviewActive: boolean;
  enterPreviewAs: (role: PlatformAccountRole) => Promise<PreviewSessionAccount | null>;
  registerPreviewAccount: (payload: {
    fullName: string;
    email: string;
    accountType: 'contributor' | 'company';
    countryCode: string;
    organizationName?: string;
  }) => Promise<{ account?: PreviewSessionAccount; error?: string }>;
  exitPreviewSession: () => void;
}

const PlatformSessionContext = createContext<PlatformSessionContextValue | null>(null);

export function PlatformSessionProvider({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAuth();
  const canUseDevPreview = Boolean(import.meta.env.DEV);
  // Preview tokens are strictly held in React memory only — never written to localStorage or sessionStorage
  const [previewToken, setPreviewToken] = useState<string | null>(null);
  const [previewAccount, setPreviewAccount] = useState<PreviewSessionAccount | null>(null);

  const enterPreviewAs = useCallback(
    async (role: PlatformAccountRole): Promise<PreviewSessionAccount | null> => {
      if (!import.meta.env.DEV) return null;
      const res = await platformApiFetch<{
        token: string;
        account: PreviewSessionAccount;
      }>('/api/v1/auth/preview/login', {
        method: 'POST',
        body: { role },
      });
      if (res.ok && res.data) {
        setPreviewToken(res.data.token);
        setPreviewAccount(res.data.account);
        return res.data.account;
      }
      return null;
    },
    [],
  );

  const registerPreviewAccount = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      accountType: 'contributor' | 'company';
      countryCode: string;
      organizationName?: string;
    }): Promise<{ account?: PreviewSessionAccount; error?: string }> => {
      if (!import.meta.env.DEV) {
        return { error: 'Preview registration is unavailable in production.' };
      }
      const res = await platformApiFetch<{
        token: string;
        account: PreviewSessionAccount;
      }>('/api/v1/auth/preview/register', {
        method: 'POST',
        body: payload,
      });
      if (res.ok && res.data) {
        setPreviewToken(res.data.token);
        setPreviewAccount(res.data.account);
        return { account: res.data.account };
      }
      return { error: res.error?.message || 'Unable to register temporary preview account.' };
    },
    [],
  );

  const exitPreviewSession = useCallback(() => {
    setPreviewToken(null);
    setPreviewAccount(null);
  }, []);

  const isPreviewActive = Boolean(import.meta.env.DEV && previewToken && previewAccount);
  const sessionToken = isPreviewActive ? previewToken : accessToken;

  return (
    <PlatformSessionContext.Provider
      value={{
        canUseDevPreview,
        sessionToken,
        previewAccount,
        activeRole: previewAccount?.role ?? null,
        isPreviewActive,
        enterPreviewAs,
        registerPreviewAccount,
        exitPreviewSession,
      }}
    >
      {children}
    </PlatformSessionContext.Provider>
  );
}

export function usePlatformSession(): PlatformSessionContextValue {
  const ctx = useContext(PlatformSessionContext);
  if (!ctx) {
    throw new Error('usePlatformSession must be used within PlatformSessionProvider');
  }
  return ctx;
}

export function CompanyRouteGuard({ children }: { children: React.ReactNode }) {
  const { user, profile, authReady } = useAuth();
  const { isPreviewActive, previewAccount } = usePlatformSession();
  const location = useLocation();

  if (
    isPreviewActive &&
    (previewAccount?.role === 'company' || previewAccount?.role === 'admin')
  ) {
    return <>{children}</>;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F8FF] flex items-center justify-center">
        <div className="text-sm font-medium text-[#737B91]">Checking organization session...</div>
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
  // company or administrator profile cannot open the company workspace.
  if (!profile || profile.role === 'contributor') {
    return <Navigate to="/contributor/dashboard" replace />;
  }

  return <>{children}</>;
}

export function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const { user, profile, authReady } = useAuth();
  const { isPreviewActive, previewAccount } = usePlatformSession();
  const location = useLocation();

  // Admin accounts must only authenticate via server-verified admin session claims
  if (isPreviewActive && previewAccount?.role === 'admin') {
    return <>{children}</>;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F8FF] flex items-center justify-center">
        <div className="text-sm font-medium text-[#737B91]">Checking administrator session...</div>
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

  if (profile?.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
