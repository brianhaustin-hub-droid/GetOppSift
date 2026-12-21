import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getMissingSupabaseEnvKeys,
  getSupabaseClient,
  isSupabaseConfigured,
} from '../lib/supabaseClient';
import {
  loginWithEmail,
  logoutAccount,
  mapSupabaseUser,
  refreshEmailVerificationStatus,
  registerWithEmail,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithGoogle,
  subscribeAuthState,
} from '../services/authService';
import { AccountType, AuthUser, RegisterPayload, UserProfile } from '../types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  accessToken: string | null;
  authReady: boolean;
  supabaseConfigured: boolean;
  missingSupabaseKeys: string[];
  signInGoogle: (accountType?: AccountType, organizationName?: string) => Promise<UserProfile>;
  signInEmail: (email: string, password: string, rememberMe: boolean) => Promise<UserProfile>;
  registerEmail: (payload: RegisterPayload) => Promise<UserProfile>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const supabaseConfigured = isSupabaseConfigured();
  const missingSupabaseKeys = getMissingSupabaseEnvKeys();

  useEffect(() => {
    const unsubscribe = subscribeAuthState((nextUser, nextProfile, nextAccessToken) => {
      setUser(nextUser);
      setProfile(nextProfile);
      setAccessToken(nextAccessToken);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInGoogle = useCallback(
    async (accountType?: AccountType, organizationName?: string) => {
      const nextProfile = await signInWithGoogle(accountType, organizationName);
      setProfile(nextProfile);
      return nextProfile;
    },
    [],
  );

  const signInEmail = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      const nextProfile = await loginWithEmail(email, password, rememberMe);
      // Hydrate auth state before the caller navigates so route guards do not
      // bounce the just-signed-in user back to /login.
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          setUser(mapSupabaseUser(data.session.user));
          setAccessToken(data.session.access_token);
          setAuthReady(true);
        }
      }
      setProfile(nextProfile);
      return nextProfile;
    },
    [],
  );

  const registerEmail = useCallback(async (payload: RegisterPayload) => {
    const nextProfile = await registerWithEmail(payload);
    setProfile(nextProfile);
    return nextProfile;
  }, []);

  const resendVerification = useCallback(async () => {
    await resendVerificationEmail();
  }, []);

  const refreshVerification = useCallback(async () => {
    const verified = await refreshEmailVerificationStatus();
    if (verified) {
      setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
      setProfile((prev) => (prev ? { ...prev, emailVerified: true } : prev));
    }
    return verified;
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    await sendPasswordReset(email);
  }, []);

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
    setProfile(null);
    setAccessToken(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        accessToken,
        authReady,
        supabaseConfigured,
        missingSupabaseKeys,
        signInGoogle,
        signInEmail,
        registerEmail,
        resendVerification,
        refreshVerification,
        requestPasswordReset,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
