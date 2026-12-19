import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  databaseId: string;
}

const REQUIRED_KEYS: Array<{ envKey: string; field: keyof FirebaseEnvConfig }> = [
  { envKey: 'VITE_FIREBASE_API_KEY', field: 'apiKey' },
  { envKey: 'VITE_FIREBASE_AUTH_DOMAIN', field: 'authDomain' },
  { envKey: 'VITE_FIREBASE_PROJECT_ID', field: 'projectId' },
  { envKey: 'VITE_FIREBASE_APP_ID', field: 'appId' },
];

export function readFirebaseEnvConfig(): FirebaseEnvConfig {
  return {
    apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
    appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
    databaseId: (import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)').trim() || '(default)',
  };
}

export function getMissingFirebaseEnvKeys(): string[] {
  const cfg = readFirebaseEnvConfig();
  return REQUIRED_KEYS.filter(({ field }) => !cfg[field]).map(({ envKey }) => envKey);
}

export function isFirebaseConfigured(): boolean {
  return getMissingFirebaseEnvKeys().length === 0;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseServices(): {
  configured: boolean;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  missingKeys: string[];
} {
  const missingKeys = getMissingFirebaseEnvKeys();
  if (missingKeys.length > 0) {
    return {
      configured: false,
      app: null,
      auth: null,
      db: null,
      missingKeys,
    };
  }

  if (!cachedApp) {
    const cfg = readFirebaseEnvConfig();
    const existing = getApps();
    cachedApp =
      existing.length > 0
        ? existing[0]
        : initializeApp({
            apiKey: cfg.apiKey,
            authDomain: cfg.authDomain,
            projectId: cfg.projectId,
            storageBucket: cfg.storageBucket || undefined,
            messagingSenderId: cfg.messagingSenderId || undefined,
            appId: cfg.appId,
          });
    cachedAuth = getAuth(cachedApp);
    cachedDb = getFirestore(cachedApp, cfg.databaseId);
  }

  return {
    configured: true,
    app: cachedApp,
    auth: cachedAuth,
    db: cachedDb,
    missingKeys: [],
  };
}
