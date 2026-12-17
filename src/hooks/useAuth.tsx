import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { getMissingFirebaseEnvKeys, isFirebaseConfigured } from '../lib/firebase';
import {
  loginWithEmail,
  logoutAccount,
  refreshEmailVerificationStatus,
  registerWithEmail,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithGoogle,
  subscribeAuthState,
} from '../services/authService';
import { AccountType, RegisterPayload, UserProfile } from '../types/auth';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  firebaseConfigured: boolean;
  missingFirebaseKeys: string[];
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
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const firebaseConfigured = isFirebaseConfigured();
  const missingFirebaseKeys = getMissingFirebaseEnvKeys();

  useEffect(() => {
    const unsubscribe = subscribeAuthState((fbUser, userProfile) => {
      setUser(fbUser);
      setProfile(userProfile);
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
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        firebaseConfigured,
        missingFirebaseKeys,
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
