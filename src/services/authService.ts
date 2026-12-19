import {
  GoogleAuthProvider,
  OAuthCredential,
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirebaseServices } from '../lib/firebase';
import { AccountType, AuthErrorInfo, RegisterPayload, UserProfile } from '../types/auth';

export class OppSiftAuthError extends Error {
  public readonly info: AuthErrorInfo;

  constructor(info: AuthErrorInfo) {
    super(info.message);
    this.name = 'OppSiftAuthError';
    this.info = info;
  }
}

function createMissingConfigError(): OppSiftAuthError {
  return new OppSiftAuthError({
    code: 'auth/unavailable',
    message:
      'Live account sign-in is currently unavailable while authentication services are offline.',
    isConfigurationError: false,
  });
}

let pendingOAuthCredential: OAuthCredential | null = null;

function mapFirebaseError(error: unknown): OppSiftAuthError {
  if (error instanceof OppSiftAuthError) {
    return error;
  }
  const fbErr = error as { code?: string; message?: string; customData?: { email?: string } };
  const code = fbErr?.code || 'auth/unknown';

  switch (code) {
    case 'auth/invalid-email':
      return new OppSiftAuthError({ code, message: 'Enter a valid email address.' });
    case 'auth/user-disabled':
      return new OppSiftAuthError({
        code,
        message: 'This account has been disabled. Contact OppSift support for assistance.',
      });
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return new OppSiftAuthError({
        code,
        message: 'The email or password you entered is incorrect.',
      });
    case 'auth/email-already-in-use':
      return new OppSiftAuthError({
        code,
        message:
          'An account with this email already exists. Sign in with your existing method to link accounts.',
      });
    case 'auth/weak-password':
      return new OppSiftAuthError({
        code,
        message: 'Choose a stronger password with at least 8 characters, including letters and numbers.',
      });
    case 'auth/too-many-requests':
      return new OppSiftAuthError({
        code,
        message: 'Too many attempts. Wait a moment before trying again.',
      });
    case 'auth/popup-closed-by-user':
      return new OppSiftAuthError({
        code,
        message: 'Google sign-in was closed before completion.',
      });
    case 'auth/popup-blocked':
      return new OppSiftAuthError({
        code,
        message: 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
      });
    case 'auth/account-exists-with-different-credential': {
      const email = fbErr?.customData?.email;
      const credential = GoogleAuthProvider.credentialFromError(error as never);
      if (credential) {
        pendingOAuthCredential = credential;
      }
      return new OppSiftAuthError({
        code,
        message:
          'An account already exists with this email using a different sign-in method. Sign in with your password to link Google authentication.',
        pendingAccountLinkEmail: email,
      });
    }
    default:
      return new OppSiftAuthError({
        code,
        message: fbErr?.message || 'Unable to complete authentication request.',
      });
  }
}

async function ensureUserProfileDocument(
  user: User,
  accountType?: AccountType,
  organizationName?: string,
): Promise<UserProfile> {
  const { db } = getFirebaseServices();
  const providerList = user.providerData.map((p) =>
    p.providerId === 'google.com' ? 'google' : 'password',
  ) as Array<'google' | 'password'>;

  const fallbackProfile: UserProfile = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'OppSift Member',
    role: accountType === 'company' ? 'company' : 'contributor',
    emailVerified: user.emailVerified,
    organizationName: organizationName || undefined,
    authProviders: providerList.length > 0 ? providerList : ['password'],
    onboardingStatus: user.emailVerified ? 'profile_incomplete' : 'pending_verification',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (!db) {
    return fallbackProfile;
  }

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as Partial<UserProfile>;
      return {
        ...fallbackProfile,
        ...existing,
        emailVerified: user.emailVerified,
        authProviders: fallbackProfile.authProviders,
      };
    }

    // Never allow client code to self-assign 'admin' role
    const safeRole: AccountType = accountType === 'company' ? 'company' : 'contributor';
    await setDoc(userRef, {
      uid: user.uid,
      email: user.email || '',
      displayName: fallbackProfile.displayName,
      role: safeRole,
      emailVerified: user.emailVerified,
      organizationName: safeRole === 'company' ? organizationName || '' : null,
      onboardingStatus: user.emailVerified ? 'profile_incomplete' : 'pending_verification',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (safeRole === 'company' && organizationName) {
      await setDoc(doc(db, 'companies', user.uid), {
        ownerUid: user.uid,
        name: organizationName.trim(),
        authorizedRepresentativeName: fallbackProfile.displayName,
        businessEmail: user.email || '',
        verificationStatus: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (safeRole === 'contributor') {
      await setDoc(doc(db, 'contributors', user.uid), {
        uid: user.uid,
        fullName: fallbackProfile.displayName,
        linkedinVerificationStatus: 'not_submitted',
        identityVerificationStatus: 'not_started',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...fallbackProfile,
      role: safeRole,
    };
  } catch {
    return fallbackProfile;
  }
}

export async function signInWithGoogle(accountType?: AccountType, organizationName?: string): Promise<UserProfile> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    throw createMissingConfigError();
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    if (pendingOAuthCredential) {
      try {
        await linkWithCredential(credential.user, pendingOAuthCredential);
        pendingOAuthCredential = null;
      } catch {
        // Ignore if already linked
      }
    }
    return await ensureUserProfileDocument(credential.user, accountType, organizationName);
  } catch (error) {
    const mapped = mapFirebaseError(error);
    if (mapped.info.pendingAccountLinkEmail && auth) {
      try {
        const methods = await fetchSignInMethodsForEmail(auth, mapped.info.pendingAccountLinkEmail);
        mapped.info.existingMethods = methods;
      } catch {
        // Ignore lookup error if email enumeration protection is active
      }
    }
    throw mapped;
  }
}

export async function registerWithEmail(payload: RegisterPayload): Promise<UserProfile> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    throw createMissingConfigError();
  }
  if (!payload.acceptedTerms || !payload.acceptedPrivacy) {
    throw new OppSiftAuthError({
      code: 'auth/consent-required',
      message: 'You must accept the Terms of Service and Privacy Policy to create an account.',
    });
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      payload.email.trim(),
      payload.password,
    );
    await updateProfile(userCredential.user, {
      displayName: payload.fullName.trim(),
    });
    await sendEmailVerification(userCredential.user, {
      url: `${window.location.origin}/verify-email`,
    });
    return await ensureUserProfileDocument(
      userCredential.user,
      payload.accountType,
      payload.organizationName,
    );
  } catch (error) {
    throw mapFirebaseError(error);
  }
}

export async function loginWithEmail(
  email: string,
  password: string,
  rememberMe: boolean,
): Promise<UserProfile> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    throw createMissingConfigError();
  }

  try {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    );
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (pendingOAuthCredential) {
      try {
        await linkWithCredential(credential.user, pendingOAuthCredential);
        pendingOAuthCredential = null;
      } catch {
        // Safe to continue if credential linking is inapplicable
      }
    }
    return await ensureUserProfileDocument(credential.user);
  } catch (error) {
    throw mapFirebaseError(error);
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    throw createMissingConfigError();
  }
  if (!auth.currentUser) {
    throw new OppSiftAuthError({
      code: 'auth/no-current-user',
      message: 'Sign in to your account to request a new verification email.',
    });
  }
  try {
    await sendEmailVerification(auth.currentUser, {
      url: `${window.location.origin}/verify-email`,
    });
  } catch (error) {
    throw mapFirebaseError(error);
  }
}

export async function refreshEmailVerificationStatus(): Promise<boolean> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth || !auth.currentUser) {
    return false;
  }
  await reload(auth.currentUser);
  return auth.currentUser.emailVerified;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    throw createMissingConfigError();
  }
  try {
    await sendPasswordResetEmail(auth, email.trim(), {
      url: `${window.location.origin}/login`,
    });
  } catch (error) {
    throw mapFirebaseError(error);
  }
}

export async function logoutAccount(): Promise<void> {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    return;
  }
  await signOut(auth);
}

export function subscribeAuthState(
  onChange: (user: User | null, profile: UserProfile | null) => void,
): () => void {
  const { configured, auth } = getFirebaseServices();
  if (!configured || !auth) {
    onChange(null, null);
    return () => {};
  }

  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      onChange(null, null);
      return;
    }
    const profile = await ensureUserProfileDocument(user);
    onChange(user, profile);
  });
}
